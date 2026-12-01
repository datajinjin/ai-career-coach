'use strict'

/*
 * 루브릭 평가 일관성 측정 (면접 답변 · 자기소개서)
 *
 * 기준 답변(같은 질문·같은 경험의 좋음/보통/보완 필요 3수준)을 실행 중인 로컬 서버로 여러 번 평가해 아래를 잽니다.
 *   - 순서 정확도: 문항 점수가 좋음 > 보통 > 보완 필요 순서로 나오는 비율 (세 쌍 비교, 동점은 틀림)
 *   - 반복 일치율: 같은 답변·같은 기준을 여러 번 평가했을 때 가장 많이 나온 판정과 같은 비율
 *   - 판단 보류 비율: 판정할 수 있는 기준 중 판단 보류가 된 비율
 *   - 인용 검증 통과율: AI가 낸 인용 중 원문에서 확인된 비율 (나머지는 서버가 버림)
 *   - (자기소개서) 인용 재배치 비율: 확인된 인용 중 AI가 말한 문장 밖에서 찾은 비율
 *
 * 사용법 (backend 폴더, 서버를 npm start로 켠 뒤 다른 터미널에서):
 *   npm run eval:consistency                          # 면접 답변 21개 × 5회 (추정 약 0.06달러)
 *   npm run eval:consistency -- --target resume       # 자기소개서 18개 × 5회 (추정 약 0.13달러)
 *   npm run eval:consistency -- --target resume --runs 3
 *
 * 실제 OpenAI API를 호출하므로 비용이 발생합니다. 결과는 eval/results/ 에 저장됩니다(git 제외).
 *   - consistency-<target>-<시각>.json : 자세한 결과(원 응답 포함)
 *   - judgments-<target>-<시각>.jsonl  : 기준 판정 한 줄씩 (사람 평가와 비교할 때 씀: npm run eval:agreement)
 *   - summary-<target>-<시각>.json, summary-<target>-latest.json : 요약(지표, 날짜, 모델, 기준 답변 수, 루브릭 버전)
 * 아래 목표값은 이 프로젝트가 정한 사전 기준이며 업계 표준이 아닙니다.
 */
require('dotenv').config()
const fs = require('fs')
const path = require('path')

const BASE_URL = (process.env.SMOKE_BASE_URL || `http://localhost:${Number(process.env.PORT) || 3000}`).replace(/\/+$/, '')
const argValue = name => {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}
const RUNS = Math.max(1, Math.min(10, Number(argValue('--runs') || 5) || 5))
const TARGET = argValue('--target') || 'interview'
const CONCURRENCY = 3
const TARGETS = { order: 0.9, agreement: 0.8, undetermined: 0.2 }
const TARGETS_NOTE = '목표값은 이 프로젝트가 정한 사전 기준이며 업계 표준이 아닙니다.'
const POINTS = { 좋음: 2, 보통: 1, '보완 필요': 0 }
const EVAL_DIR = path.join(__dirname, '..', 'eval')
const RESULTS_DIR = process.env.EVAL_RESULTS_DIR || path.join(EVAL_DIR, 'results')
const BACKEND_DIR = path.join(__dirname, '..')
const label = name => path.relative(BACKEND_DIR, path.join(RESULTS_DIR, name)).split(path.sep).join('/')

// 측정 대상별 설정: 기준 답변 파일, API, 요청 본문, 응답에서 문항 평가 꺼내기
const CONFIG = {
  interview: {
    label: '면접 답변',
    goldenFile: 'goldenAnswers.json',
    endpoint: '/api/interview/evaluate',
    costPerEvaluation: 0.0006,
    body: (set, variant) => ({
      company: set.company,
      position: set.position,
      personality: '차분한 분석형',
      items: [{ number: set.number, stage: set.stage, question: set.question, answer: variant.answer }]
    }),
    itemOf: evaluation => evaluation.items?.[0]
  },
  resume: {
    label: '자기소개서',
    goldenFile: 'resumeGoldenAnswers.json',
    endpoint: '/api/resume/evaluate',
    costPerEvaluation: 0.0014,
    body: (set, variant) => ({ company: set.company, position: set.position, question: set.question, answer: variant.answer }),
    itemOf: evaluation => evaluation.item
  }
}

function questionRatio(item) {
  let points = 0
  let judged = 0
  for (const criterion of item?.criteria || []) {
    if (criterion.level in POINTS) {
      points += POINTS[criterion.level]
      judged++
    }
  }
  return judged ? points / (judged * 2) : null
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

const round = value => (value === null ? null : Math.round(value * 10000) / 10000)
const ratio = (part, whole) => (whole ? part / whole : null)
const mean = list => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null)

// 실행 결과에서 지표를 계산합니다. (화면·저장 공통)
function computeMetrics(ok, golden, config, runs) {
  // 1) 순서 정확도
  let pairs = 0
  let correct = 0
  let extremes = 0
  let extremesCorrect = 0
  const orderDetail = []
  for (let run = 0; run < runs; run++) {
    for (const set of golden.sets) {
      const scoreOf = level => {
        const found = ok.find(r => r.run === run && r.setId === set.id && r.level === level)
        return found ? questionRatio(config.itemOf(found.evaluation)) : null
      }
      const good = scoreOf('좋음')
      const fair = scoreOf('보통')
      const weak = scoreOf('보완 필요')
      for (const [high, low] of [[good, fair], [fair, weak], [good, weak]]) {
        if (high === null || low === null) continue
        pairs++
        if (high > low) correct++
      }
      if (good !== null && weak !== null) {
        extremes++
        if (good > weak) extremesCorrect++
      }
      orderDetail.push({ run, set: set.id, good, fair, weak })
    }
  }

  // 2) 반복 일치율, 3) 판단 보류 비율
  const levelsByKey = new Map()
  let decidable = 0
  let undetermined = 0
  for (const result of ok) {
    for (const criterion of config.itemOf(result.evaluation)?.criteria || []) {
      if (criterion.level === '해당 없음') continue
      decidable++
      if (criterion.level === '판단 보류') undetermined++
      const key = `${result.setId}|${result.level}|${criterion.id}`
      if (!levelsByKey.has(key)) levelsByKey.set(key, [])
      levelsByKey.get(key).push(criterion.level)
    }
  }
  const agreements = [...levelsByKey.values()].filter(list => list.length > 1).map(list => {
    const counts = {}
    for (const level of list) counts[level] = (counts[level] || 0) + 1
    return Math.max(...Object.values(counts)) / list.length
  })

  // 4) 인용 검증 통과율, 5) 인용 재배치 비율, 토큰
  const sum = key => ok.reduce((total, r) => total + (Number(r.evaluation.meta?.[key]) || 0), 0)
  const returned = sum('quotesReturned')
  const verified = sum('quotesVerified')
  const hasRelocated = ok.some(r => typeof r.evaluation.meta?.quotesRelocated === 'number')
  const relocated = sum('quotesRelocated')
  const usage = ok.map(r => r.evaluation.meta?.usage).filter(u => u && Number.isFinite(u.inputTokens) && Number.isFinite(u.outputTokens))

  return {
    metrics: {
      orderAccuracy: ratio(correct, pairs),
      extremeOrderAccuracy: ratio(extremesCorrect, extremes),
      repeatAgreement: runs > 1 ? mean(agreements) : null,
      undeterminedRate: ratio(undetermined, decidable),
      quoteVerifiedRate: ratio(verified, returned),
      quoteRelocatedRate: hasRelocated ? ratio(relocated, verified) : null
    },
    counts: {
      orderPairs: pairs,
      agreementKeys: agreements.length,
      decidableCriteria: decidable,
      undetermined,
      quotesReturned: returned,
      quotesVerified: verified,
      quotesRelocated: hasRelocated ? relocated : null
    },
    tokens: usage.length
      ? { evaluations: usage.length, avgInput: Math.round(mean(usage.map(u => u.inputTokens))), avgOutput: Math.round(mean(usage.map(u => u.outputTokens))) }
      : null,
    orderDetail
  }
}

// 기준 판정 한 줄씩 (사람 평가와 비교용)
function judgmentLines(ok, config, runId, rubricVersion, model) {
  const lines = []
  for (const result of ok) {
    for (const criterion of config.itemOf(result.evaluation)?.criteria || []) {
      if (criterion.level === '해당 없음') continue
      lines.push(JSON.stringify({
        runId,
        target: TARGET,
        rubricVersion,
        model,
        setId: result.setId,
        intendedLevel: result.level,
        criterionId: criterion.id,
        run: result.run,
        aiLevel: criterion.level,
        evidence: (criterion.evidence || []).map(e => ({ start: e.start, end: e.end, text: e.text }))
      }))
    }
  }
  return lines
}

async function main() {
  const config = CONFIG[TARGET]
  if (!config) {
    console.error(`--target은 ${Object.keys(CONFIG).join(' 또는 ')}만 쓸 수 있어요.`)
    process.exitCode = 1
    return
  }
  const golden = JSON.parse(fs.readFileSync(path.join(EVAL_DIR, config.goldenFile), 'utf8'))
  const variantCount = golden.sets.reduce((total, set) => total + set.variants.length, 0)
  console.log(`${config.label} 루브릭 평가 일관성 측정 — 서버 ${BASE_URL}`)
  console.log(`기준 답변 ${variantCount}개 × ${RUNS}회 = 평가 ${variantCount * RUNS}회 (추정 비용 약 ${(variantCount * RUNS * config.costPerEvaluation).toFixed(2)}달러)\n`)

  try {
    await fetch(`${BASE_URL}/`)
  } catch {
    console.error(`서버에 연결하지 못했어요: ${BASE_URL} (npm start로 먼저 켜 주세요)`)
    process.exitCode = 1
    return
  }

  const tasks = []
  for (let run = 0; run < RUNS; run++) {
    for (const set of golden.sets) {
      for (const variant of set.variants) {
        tasks.push(async () => {
          const response = await fetch(`${BASE_URL}${config.endpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(config.body(set, variant))
          })
          const data = await response.json().catch(() => null)
          if (!response.ok || !data?.success) throw new Error(`HTTP ${response.status} ${data?.message || ''}`)
          return { run, setId: set.id, level: variant.level, evaluation: data.evaluation }
        })
      }
    }
  }
  const startedAt = new Date()
  const results = await runPool(tasks, CONCURRENCY)
  const durationSeconds = Math.round((Date.now() - startedAt.getTime()) / 1000)
  const ok = results.filter(result => result.ok).map(result => result.value)
  const failures = results.filter(result => !result.ok)
  const { metrics, counts, tokens, orderDetail } = computeMetrics(ok, golden, config, RUNS)

  const rubricVersion = ok.find(r => r.evaluation.rubricVersion)?.evaluation.rubricVersion || null
  const responseModel = ok.find(r => r.evaluation.meta?.model)?.evaluation.meta.model
  const model = responseModel || (TARGET === 'interview' ? process.env.INTERVIEW_MODEL || 'gpt-6-luna' : null)
  const modelSource = responseModel ? 'response' : 'server-env-default'

  const pct = value => (value === null ? '측정 불가' : `${(value * 100).toFixed(1)}%`)
  const mark = (value, target, lowerIsBetter = false) =>
    value === null ? '측정 불가' : (lowerIsBetter ? value <= target : value >= target) ? '목표 충족' : '목표 미달'

  console.log(`평가 ${ok.length}회 성공, ${failures.length}회 실패 · ${durationSeconds}초\n`)
  console.log(`순서 정확도      ${pct(metrics.orderAccuracy)}  (목표 ${TARGETS.order * 100}% 이상) → ${mark(metrics.orderAccuracy, TARGETS.order)}`)
  console.log(`  좋음 > 보완 필요 ${pct(metrics.extremeOrderAccuracy)}`)
  console.log(`반복 일치율      ${pct(metrics.repeatAgreement)}  (목표 ${TARGETS.agreement * 100}% 이상) → ${RUNS > 1 ? mark(metrics.repeatAgreement, TARGETS.agreement) : '2회 이상 실행 필요'}`)
  console.log(`판단 보류 비율   ${pct(metrics.undeterminedRate)}  (목표 ${TARGETS.undetermined * 100}% 이하) → ${mark(metrics.undeterminedRate, TARGETS.undetermined, true)}`)
  console.log(`인용 검증 통과율 ${pct(metrics.quoteVerifiedRate)}  (AI 인용 ${counts.quotesReturned}개 중 ${counts.quotesVerified}개가 원문에 있음, 나머지는 서버가 버림)`)
  if (metrics.quoteRelocatedRate !== null) {
    console.log(`인용 재배치 비율 ${pct(metrics.quoteRelocatedRate)}  (확인된 인용 중 AI가 말한 문장 밖에서 찾은 비율)`)
  }
  if (tokens) console.log(`평균 토큰        입력 ${tokens.avgInput} · 출력 ${tokens.avgOutput} (평가 ${tokens.evaluations}회 기준)`)
  console.log(`※ ${TARGETS_NOTE}`)
  if (failures.length) console.log(`\n실패한 평가 예: ${failures.slice(0, 3).map(f => f.error).join(' / ')}`)

  console.log('\n세트별 문항 점수 비율 (좋음 / 보통 / 보완 필요, 1회차)')
  for (const row of orderDetail.filter(row => row.run === 0)) {
    const f = value => (value === null ? '—' : value.toFixed(2))
    console.log(`  ${row.set.padEnd(26)} ${f(row.good)} / ${f(row.fair)} / ${f(row.weak)}`)
  }

  fs.mkdirSync(RESULTS_DIR, { recursive: true })
  const stamp = startedAt.toISOString().replace(/[:.]/g, '-')
  const runId = `${TARGET}-${stamp}`
  const detailFile = `consistency-${TARGET}-${stamp}.json`
  const judgmentsFile = `judgments-${TARGET}-${stamp}.jsonl`
  const summaryFile = `summary-${TARGET}-${stamp}.json`

  fs.writeFileSync(path.join(RESULTS_DIR, detailFile), JSON.stringify({
    createdAt: startedAt.toISOString(),
    target: TARGET,
    runs: RUNS,
    targets: TARGETS,
    metrics,
    counts,
    failures: failures.length,
    orderDetail,
    raw: ok
  }, null, 2))
  fs.writeFileSync(path.join(RESULTS_DIR, judgmentsFile), judgmentLines(ok, config, runId, rubricVersion, model).join('\n') + '\n')

  // 나중에 "평가 신뢰성·한계" 화면에서 읽을 요약 (원 응답·답변 원문은 넣지 않음)
  const summary = {
    schemaVersion: 1,
    kind: 'evaluation-consistency',
    runId,
    target: TARGET,
    createdAt: startedAt.toISOString(),
    date: startedAt.toISOString().slice(0, 10),
    model,
    modelSource,
    rubricVersion,
    golden: {
      file: `eval/${config.goldenFile}`,
      version: golden.version ?? null,
      status: golden.status || '',
      sets: golden.sets.length,
      answers: variantCount
    },
    runs: RUNS,
    evaluations: { planned: tasks.length, succeeded: ok.length, failed: failures.length },
    metrics: Object.fromEntries(Object.entries(metrics).map(([key, value]) => [key, round(value)])),
    counts,
    targets: { orderAccuracy: TARGETS.order, repeatAgreement: TARGETS.agreement, undeterminedRateMax: TARGETS.undetermined },
    targetsMet: {
      orderAccuracy: metrics.orderAccuracy === null ? null : metrics.orderAccuracy >= TARGETS.order,
      repeatAgreement: metrics.repeatAgreement === null ? null : metrics.repeatAgreement >= TARGETS.agreement,
      undeterminedRate: metrics.undeterminedRate === null ? null : metrics.undeterminedRate <= TARGETS.undetermined
    },
    targetsNote: TARGETS_NOTE,
    tokens,
    durationSeconds,
    files: { detail: label(detailFile), judgments: label(judgmentsFile) }
  }
  const summaryText = JSON.stringify(summary, null, 2) + '\n'
  fs.writeFileSync(path.join(RESULTS_DIR, summaryFile), summaryText)
  fs.writeFileSync(path.join(RESULTS_DIR, `summary-${TARGET}-latest.json`), summaryText)

  console.log(`\n요약: ${label(summaryFile)} (summary-${TARGET}-latest.json에도 저장)`)
  console.log(`기준 판정: ${label(judgmentsFile)} → 사람 평가와 비교: npm run eval:agreement -- --target ${TARGET}`)
  console.log(`자세한 결과: ${label(detailFile)}`)
}

if (require.main === module) main()

module.exports = { computeMetrics, judgmentLines, CONFIG }
