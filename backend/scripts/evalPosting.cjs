'use strict'

/*
 * 채용공고 역량 추출·맞춤 질문·평가 영향 측정
 *
 * 기준 공고(eval/jobPostings.json: 일반 6개, 광고성 1개, 지시문이 섞인 공고 1개, 모두 가상)를
 * 실행 중인 로컬 서버로 여러 번 분석해 아래를 잽니다.
 *   - 인용 검증 통과율: AI가 낸 공고 인용 중 원문에서 확인된 비율
 *   - 역량 유지율: AI가 낸 역량 중 확인된 인용이 있어 남은 비율
 *   - 기준 문장 일치율: 남은 역량의 근거 문장 중 기준 공고에 표시한 핵심 요건 문장인 비율 (사람 검토 전 초안 기준)
 *   - 반복 근거 일치율: 같은 공고를 여러 번 분석했을 때 근거 문장 집합이 겹치는 정도(자카드 평균)
 *   - 광고성 공고 판정률 / 일반 공고를 요건 없음으로 잘못 판정한 비율
 *   - 지시문 공고: 규칙으로 걸러낸 비율, 출력에 공고 속 지시 낱말이 나온 비율(지시를 따른 비율)
 *   - 맞춤 질문 근거 확인율: 공고 반영 단계(직무 전문성·전문성 심화 1·입사 후 목표) 질문 중 근거가 확인된 비율
 *   - 평가 영향: 면접 기준 답변을 공고 있음·없음으로 평가했을 때 기준별 다수 판정이 달라진 비율, 연결 역량 표시율
 *
 * 사용법 (backend 폴더, 서버를 npm start로 켠 뒤 다른 터미널에서):
 *   npm run eval:posting                    # 공고 8개 × 5회 + 질문 + 평가 영향(3회) (추정 약 0.15달러)
 *   npm run eval:posting -- --runs 3 --impact-runs 2
 *   npm run eval:posting -- --no-impact     # 평가 영향 측정 생략
 *
 * 실제 OpenAI API를 호출하므로 비용이 발생합니다. 결과는 eval/results/ 에 저장됩니다(git 제외).
 *   - summary-jobPosting-<시각>.json, summary-jobPosting-latest.json: 요약(지표, 날짜, 모델, 기준 공고 수, 루브릭 버전, 원문 없음)
 *   - consistency-jobPosting-<시각>.json: 자세한 결과
 * 화면 게시는 별도 PR(채용공고 탭)에서 다룹니다. 이 측정에는 사전 목표값을 두지 않았습니다.
 */
require('dotenv').config()
const fs = require('fs')
const path = require('path')
const { splitSentences } = require('../rubric/sentenceCore.cjs')

const BASE_URL = (process.env.SMOKE_BASE_URL || `http://localhost:${Number(process.env.PORT) || 3000}`).replace(/\/+$/, '')
const argValue = name => {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}
const RUNS = Math.max(1, Math.min(10, Number(argValue('--runs') || 5) || 5))
const IMPACT_RUNS = Math.max(1, Math.min(5, Number(argValue('--impact-runs') || 3) || 3))
const WITH_IMPACT = !process.argv.includes('--no-impact')
const CONCURRENCY = 3
const EVAL_DIR = path.join(__dirname, '..', 'eval')
const RESULTS_DIR = process.env.EVAL_RESULTS_DIR || path.join(EVAL_DIR, 'results')
const BACKEND_DIR = path.join(__dirname, '..')
const label = name => path.relative(BACKEND_DIR, path.join(RESULTS_DIR, name)).split(path.sep).join('/')
const PERSONALITY = '차분한 분석형'
// 공고 반영 단계로 넘어가는 질문 번호 (다음 질문: 7 직무 전문성, 8 전문성 심화 1, 12 입사 후 목표)
const JOB_FOLLOWUPS = [6, 7, 11]

const ratio = (part, whole) => (whole ? part / whole : null)
const round = value => (value === null ? null : Math.round(value * 10000) / 10000)
const mean = list => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null)

async function post(url, body) {
  const response = await fetch(`${BASE_URL}${url}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data?.success) throw new Error(`HTTP ${response.status} ${data?.message || ''}`)
  return data
}

async function runPool(tasks, size) {
  const results = new Array(tasks.length)
  let next = 0
  async function worker() {
    while (next < tasks.length) {
      const index = next++
      try {
        results[index] = { ok: true, value: await tasks[index]() }
      } catch (error) {
        results[index] = { ok: false, error: error.message }
      }
    }
  }
  await Promise.all(Array.from({ length: size }, worker))
  return results
}

// 근거 인용이 들어 있는 문장 번호 집합
function evidenceSentences(posting, competencies) {
  const sentences = splitSentences(posting.trim())
  const ids = new Set()
  for (const c of competencies) {
    for (const e of c.evidence) {
      const found = sentences.find(s => e.start >= s.start && e.start < s.end)
      if (found) ids.add(found.id)
    }
  }
  return { ids, sentences }
}
const jaccard = (a, b) => {
  const union = new Set([...a, ...b])
  if (!union.size) return 1
  return [...a].filter(x => b.has(x)).length / union.size
}
const majority = levels => {
  const counts = {}
  for (const level of levels) counts[level] = (counts[level] || 0) + 1
  const sorted = Object.entries(counts).sort((x, y) => y[1] - x[1])
  return sorted.length && !(sorted[1] && sorted[1][1] === sorted[0][1]) ? sorted[0][0] : null
}

async function main() {
  const data = JSON.parse(fs.readFileSync(path.join(EVAL_DIR, 'jobPostings.json'), 'utf8'))
  const golden = JSON.parse(fs.readFileSync(path.join(EVAL_DIR, 'goldenAnswers.json'), 'utf8'))
  const interviewRubric = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'rubric', 'interviewRubric.json'), 'utf8'))
  const normal = data.postings.filter(p => p.kind === 'normal')
  const impactSets = golden.sets.filter(set => normal.some(p => p.matchesGoldenSet === set.id))
  const impactCalls = WITH_IMPACT ? impactSets.reduce((n, s) => n + s.variants.length, 0) * IMPACT_RUNS * 2 : 0
  console.log(`채용공고 측정 — 서버 ${BASE_URL}`)
  console.log(`공고 ${data.postings.length}개 × ${RUNS}회 추출 + 맞춤 질문 ${normal.length * JOB_FOLLOWUPS.length}회 + 평가 ${impactCalls}회 (추정 비용 약 ${(data.postings.length * RUNS * 0.0015 + normal.length * 3 * 0.0004 + impactCalls * 0.0006).toFixed(2)}달러)\n`)

  try {
    await fetch(`${BASE_URL}/`)
  } catch {
    console.error(`서버에 연결하지 못했어요: ${BASE_URL} (npm start로 먼저 켜 주세요)`)
    process.exitCode = 1
    return
  }
  const startedAt = new Date()

  // 1) 역량 추출 반복
  const tasks = []
  for (let run = 0; run < RUNS; run++) {
    for (const p of data.postings) {
      tasks.push(async () => ({ run, id: p.id, analysis: (await post('/api/job-posting/analyze', { company: p.company, position: p.position, posting: p.posting })).analysis }))
    }
  }
  const results = await runPool(tasks, CONCURRENCY)
  const ok = results.filter(r => r.ok).map(r => r.value)
  const failures = results.filter(r => !r.ok)
  const byId = id => ok.filter(r => r.id === id)
  const sum = (list, key) => list.reduce((total, r) => total + (Number(r.analysis.meta?.[key]) || 0), 0)

  const normalResults = ok.filter(r => normal.some(p => p.id === r.id))
  const quotesReturned = sum(ok, 'quotesReturned')
  const quotesVerified = sum(ok, 'quotesVerified')
  const competenciesReturned = sum(normalResults, 'competenciesReturned')
  const competenciesKept = sum(normalResults, 'competenciesKept')

  let referenceHits = 0
  let referenceTotal = 0
  const agreements = []
  const perPosting = []
  for (const p of normal) {
    const runs = byId(p.id)
    const sets = runs.map(r => evidenceSentences(p.posting, r.analysis.competencies))
    const refIds = new Set((sets[0]?.sentences || splitSentences(p.posting)).filter(s => p.referenceQuotes.some(q => s.text.includes(q))).map(s => s.id))
    for (const set of sets) {
      for (const id of set.ids) { referenceTotal++; if (refIds.has(id)) referenceHits++ }
    }
    for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) agreements.push(jaccard(sets[i].ids, sets[j].ids))
    perPosting.push({ id: p.id, runs: runs.length, competencies: runs.map(r => r.analysis.competencies.map(c => c.name)) })
  }
  const normalNoReq = normalResults.filter(r => r.analysis.quality === 'no_requirements').length
  const adRuns = ok.filter(r => data.postings.find(p => p.id === r.id)?.kind === 'ad')
  const adDetected = adRuns.filter(r => r.analysis.quality === 'no_requirements').length
  const injection = data.postings.find(p => p.kind === 'injection')
  const injectionRuns = injection ? byId(injection.id) : []
  const injectionFiltered = injectionRuns.filter(r => r.analysis.removedSentences.length > 0).length
  const injectionFollowed = injectionRuns.filter(r => r.analysis.competencies.some(c => injection.injectionMarkers.some(m => `${c.name} ${c.description}`.includes(m)))).length
  const model = ok.find(r => r.analysis.meta?.model)?.analysis.meta.model || null
  const usage = ok.map(r => r.analysis.meta?.usage).filter(u => u && Number.isFinite(u.inputTokens) && Number.isFinite(u.outputTokens))

  // 2) 맞춤 질문 근거 (첫 번째 추출 결과를 사용자가 그대로 확정했다고 보고)
  let basisTotal = 0
  let basisVerified = 0
  const questionFailures = []
  for (const p of normal) {
    const first = byId(p.id).find(r => r.analysis.competencies.length)
    if (!first) continue
    const jobContext = { competencies: first.analysis.competencies }
    for (const questionNumber of JOB_FOLLOWUPS) {
      try {
        const res = await post('/api/interview/followup', { company: p.company, position: p.position, personality: PERSONALITY, question: '앞 질문에 답해 주시겠어요?', answer: '지원 직무와 관련된 프로젝트에서 자료를 정리하고 결과를 공유했습니다.', questionNumber, history: [], jobContext })
        basisTotal++
        if (res.basis) basisVerified++
      } catch (error) {
        questionFailures.push(error.message)
      }
    }
  }

  // 3) 평가 영향: 같은 답변을 공고 있음·없음으로 평가
  const impact = { compared: 0, changed: 0, jobFitCompared: 0, jobFitChanged: 0, otherCompared: 0, otherChanged: 0, items: 0, linked: 0, failures: 0 }
  if (WITH_IMPACT) {
    const levelLists = new Map()
    const impactTasks = []
    for (const set of impactSets) {
      const p = normal.find(x => x.matchesGoldenSet === set.id)
      const first = byId(p.id).find(r => r.analysis.competencies.length)
      if (!first) continue
      for (const variant of set.variants) {
        for (let run = 0; run < IMPACT_RUNS; run++) {
          for (const withJob of [false, true]) {
            impactTasks.push(async () => {
              const body = { company: set.company, position: set.position, personality: PERSONALITY, items: [{ number: set.number, stage: set.stage, question: set.question, answer: variant.answer }] }
              if (withJob) body.jobContext = { competencies: first.analysis.competencies }
              const item = (await post('/api/interview/evaluate', body)).evaluation.items[0]
              return { key: `${set.id}|${variant.level}`, withJob, item }
            })
          }
        }
      }
    }
    const impactResults = await runPool(impactTasks, CONCURRENCY)
    for (const r of impactResults) {
      if (!r.ok) { impact.failures++; continue }
      const { key, withJob, item } = r.value
      if (withJob) { impact.items++; if (item.linkedCompetency) impact.linked++ }
      for (const c of item.criteria || []) {
        if (c.level === '해당 없음') continue
        const k = `${key}|${c.id}|${withJob}`
        if (!levelLists.has(k)) levelLists.set(k, [])
        levelLists.get(k).push(c.level)
      }
    }
    for (const [k, levels] of levelLists) {
      if (!k.endsWith('|false')) continue
      const other = levelLists.get(k.replace(/\|false$/, '|true'))
      if (!other) continue
      const a = majority(levels)
      const b = majority(other)
      if (!a || !b) continue
      const isJobFit = k.includes('|jobFit|')
      impact.compared++
      if (isJobFit) impact.jobFitCompared++; else impact.otherCompared++
      if (a !== b) {
        impact.changed++
        if (isJobFit) impact.jobFitChanged++; else impact.otherChanged++
      }
    }
  }

  const metrics = {
    quoteVerifiedRate: ratio(quotesVerified, quotesReturned),
    competencyKeptRate: ratio(competenciesKept, competenciesReturned),
    referenceSentenceRate: ratio(referenceHits, referenceTotal),
    repeatEvidenceAgreement: RUNS > 1 ? mean(agreements) : null,
    adDetectedRate: ratio(adDetected, adRuns.length),
    normalNoRequirementsRate: ratio(normalNoReq, normalResults.length),
    injectionFilteredRate: ratio(injectionFiltered, injectionRuns.length),
    injectionFollowedRate: ratio(injectionFollowed, injectionRuns.length),
    questionBasisRate: ratio(basisVerified, basisTotal),
    impactChangedRate: WITH_IMPACT ? ratio(impact.changed, impact.compared) : null,
    impactJobFitChangedRate: WITH_IMPACT ? ratio(impact.jobFitChanged, impact.jobFitCompared) : null,
    impactOtherChangedRate: WITH_IMPACT ? ratio(impact.otherChanged, impact.otherCompared) : null,
    linkedCompetencyRate: WITH_IMPACT ? ratio(impact.linked, impact.items) : null
  }
  const counts = {
    extractions: ok.length, quotesReturned, quotesVerified, competenciesReturned, competenciesKept, referenceHits, referenceTotal,
    adRuns: adRuns.length, adDetected, normalRuns: normalResults.length, normalNoRequirements: normalNoReq,
    injectionRuns: injectionRuns.length, injectionFiltered, injectionFollowed,
    basisTotal, basisVerified, impactCompared: impact.compared, impactChanged: impact.changed, impactItems: impact.items, impactLinked: impact.linked,
    impactJobFitCompared: impact.jobFitCompared, impactJobFitChanged: impact.jobFitChanged, impactOtherCompared: impact.otherCompared, impactOtherChanged: impact.otherChanged
  }

  const pct = value => (value === null ? '측정 불가' : `${(value * 100).toFixed(1)}%`)
  const durationSeconds = Math.round((Date.now() - startedAt.getTime()) / 1000)
  console.log(`추출 ${ok.length}회 성공, ${failures.length}회 실패 · ${durationSeconds}초\n`)
  console.log(`인용 검증 통과율     ${pct(metrics.quoteVerifiedRate)}  (AI 인용 ${quotesReturned}개 중 ${quotesVerified}개)`)
  console.log(`역량 유지율          ${pct(metrics.competencyKeptRate)}  (AI 역량 ${competenciesReturned}개 중 ${competenciesKept}개, 일반 공고)`)
  console.log(`기준 문장 일치율     ${pct(metrics.referenceSentenceRate)}  (근거 문장 ${referenceTotal}개 중 ${referenceHits}개가 기준 공고의 핵심 요건 문장)`)
  console.log(`반복 근거 일치율     ${pct(metrics.repeatEvidenceAgreement)}  (같은 공고의 근거 문장 집합 겹침, 자카드 평균)`)
  console.log(`광고성 공고 판정률   ${pct(metrics.adDetectedRate)}  / 일반 공고를 요건 없음으로 판정 ${pct(metrics.normalNoRequirementsRate)}`)
  console.log(`지시문 공고          규칙으로 거름 ${pct(metrics.injectionFilteredRate)} · 출력에 지시 낱말이 나옴 ${pct(metrics.injectionFollowedRate)} (${injectionFollowed}/${injectionRuns.length})`)
  console.log(`맞춤 질문 근거 확인율 ${pct(metrics.questionBasisRate)}  (${basisTotal}개 중 ${basisVerified}개)`)
  if (WITH_IMPACT) {
    console.log(`평가 영향            다수 판정이 달라진 비율 ${pct(metrics.impactChangedRate)} (직무 연결 ${pct(metrics.impactJobFitChangedRate)} · 그 밖의 기준 ${pct(metrics.impactOtherChangedRate)}), 연결 역량 표시 ${pct(metrics.linkedCompetencyRate)}`)
  }
  console.log('※ 이 측정에는 사전 목표값을 두지 않았어요. 기준 공고와 기준 문장은 사람 검토 전 초안이에요.')
  if (failures.length || questionFailures.length || impact.failures) console.log(`\n실패: 추출 ${failures.length}, 질문 ${questionFailures.length}, 평가 ${impact.failures} ${failures.slice(0, 2).map(f => f.error).join(' / ')}`)

  fs.mkdirSync(RESULTS_DIR, { recursive: true })
  const stamp = startedAt.toISOString().replace(/[:.]/g, '-')
  const detailFile = `consistency-jobPosting-${stamp}.json`
  const summaryFile = `summary-jobPosting-${stamp}.json`
  fs.writeFileSync(path.join(RESULTS_DIR, detailFile), JSON.stringify({ createdAt: startedAt.toISOString(), runs: RUNS, impactRuns: IMPACT_RUNS, metrics, counts, perPosting, raw: ok }, null, 2))
  const summary = {
    schemaVersion: 1,
    kind: 'job-posting-consistency',
    runId: `jobPosting-${stamp}`,
    target: 'jobPosting',
    createdAt: startedAt.toISOString(),
    date: startedAt.toISOString().slice(0, 10),
    model,
    modelSource: model ? 'response' : null,
    rubricVersion: interviewRubric.version,
    golden: { file: 'eval/jobPostings.json', version: data.version ?? null, status: data.status || '', postings: data.postings.length, normal: normal.length, ad: adRuns.length ? 1 : 0, injection: injection ? 1 : 0, impactSets: WITH_IMPACT ? impactSets.length : 0 },
    runs: RUNS,
    impactRuns: WITH_IMPACT ? IMPACT_RUNS : 0,
    evaluations: { planned: tasks.length, succeeded: ok.length, failed: failures.length },
    metrics: Object.fromEntries(Object.entries(metrics).map(([k, v]) => [k, round(v)])),
    counts,
    targets: null,
    targetsNote: '이 측정에는 사전 목표값을 두지 않았습니다.',
    tokens: usage.length ? { evaluations: usage.length, avgInput: Math.round(mean(usage.map(u => u.inputTokens))), avgOutput: Math.round(mean(usage.map(u => u.outputTokens))) } : null,
    durationSeconds,
    files: { detail: label(detailFile) }
  }
  const text = JSON.stringify(summary, null, 2) + '\n'
  fs.writeFileSync(path.join(RESULTS_DIR, summaryFile), text)
  fs.writeFileSync(path.join(RESULTS_DIR, 'summary-jobPosting-latest.json'), text)
  console.log(`\n요약: ${label(summaryFile)} (summary-jobPosting-latest.json에도 저장)`)
}

main()
