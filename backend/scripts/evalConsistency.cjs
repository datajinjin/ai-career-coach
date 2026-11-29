'use strict'

/*
 * 루브릭 평가 일관성 측정
 *
 * 기준 답변(eval/goldenAnswers.json: 같은 질문·같은 경험의 좋음/보통/보완 필요 3수준 × 7세트)을
 * 실행 중인 로컬 서버의 /api/interview/evaluate 로 여러 번 평가해 아래를 잽니다.
 *   - 순서 정확도: 문항 점수가 좋음 > 보통 > 보완 필요 순서로 나오는 비율 (세 쌍 비교, 동점은 틀림)
 *   - 반복 일치율: 같은 답변·같은 기준을 여러 번 평가했을 때 가장 많이 나온 판정과 같은 비율
 *   - 판단 보류 비율: 판정할 수 있는 기준 중 판단 보류가 된 비율
 *   - 인용 검증 통과율: AI가 낸 인용 중 원문에서 확인된 비율 (나머지는 서버가 버림)
 *
 * 사용법 (backend 폴더, 서버를 npm start로 켠 뒤 다른 터미널에서):
 *   npm run eval:consistency              # 5회 반복 (추정 약 0.06달러)
 *   npm run eval:consistency -- --runs 3
 *
 * 실제 OpenAI API를 호출하므로 비용이 발생합니다. 결과는 eval/results/ 에 저장됩니다(git 제외).
 * 아래 목표값은 이 프로젝트가 정한 사전 기준이며 업계 표준이 아닙니다.
 */
require('dotenv').config()
const fs = require('fs')
const path = require('path')

const BASE_URL = (process.env.SMOKE_BASE_URL || `http://localhost:${Number(process.env.PORT) || 3000}`).replace(/\/+$/, '')
const runsArg = process.argv.indexOf('--runs')
const RUNS = Math.max(1, Math.min(10, Number(runsArg >= 0 ? process.argv[runsArg + 1] : 5) || 5))
const CONCURRENCY = 3
const TARGETS = { order: 0.9, agreement: 0.8, undetermined: 0.2 }
const POINTS = { 좋음: 2, 보통: 1, '보완 필요': 0 }

const golden = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'eval', 'goldenAnswers.json'), 'utf8'))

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

async function evaluate(set, variant) {
  const response = await fetch(`${BASE_URL}/api/interview/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      company: set.company,
      position: set.position,
      personality: '차분한 분석형',
      items: [{ number: set.number, stage: set.stage, question: set.question, answer: variant.answer }]
    })
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data?.success) throw new Error(`HTTP ${response.status} ${data?.message || ''}`)
  return data.evaluation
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

async function main() {
  const variantCount = golden.sets.reduce((sum, set) => sum + set.variants.length, 0)
  console.log(`루브릭 평가 일관성 측정 — 서버 ${BASE_URL}`)
  console.log(`기준 답변 ${variantCount}개 × ${RUNS}회 = 평가 ${variantCount * RUNS}회 (추정 비용 약 ${(variantCount * RUNS * 0.0006).toFixed(2)}달러)\n`)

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
        tasks.push(async () => ({ run, setId: set.id, level: variant.level, evaluation: await evaluate(set, variant) }))
      }
    }
  }
  const started = Date.now()
  const results = await runPool(tasks, CONCURRENCY)
  const ok = results.filter(result => result.ok).map(result => result.value)
  const failures = results.filter(result => !result.ok)

  // 1) 순서 정확도
  let pairs = 0
  let correct = 0
  let extremes = 0
  let extremesCorrect = 0
  const orderDetail = []
  for (let run = 0; run < RUNS; run++) {
    for (const set of golden.sets) {
      const ratio = level => {
        const found = ok.find(r => r.run === run && r.setId === set.id && r.level === level)
        return found ? questionRatio(found.evaluation.items[0]) : null
      }
      const good = ratio('좋음')
      const fair = ratio('보통')
      const weak = ratio('보완 필요')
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
    const item = result.evaluation.items[0]
    for (const criterion of item?.criteria || []) {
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

  // 4) 인용 검증 통과율
  const returned = ok.reduce((sum, r) => sum + (r.evaluation.meta?.quotesReturned || 0), 0)
  const verified = ok.reduce((sum, r) => sum + (r.evaluation.meta?.quotesVerified || 0), 0)

  const order = pairs ? correct / pairs : null
  const agreement = agreements.length ? agreements.reduce((a, b) => a + b, 0) / agreements.length : null
  const undeterminedRate = decidable ? undetermined / decidable : null
  const pct = value => (value === null ? '측정 불가' : `${(value * 100).toFixed(1)}%`)
  const mark = (value, target, lowerIsBetter = false) =>
    value === null ? '측정 불가' : (lowerIsBetter ? value <= target : value >= target) ? '목표 충족' : '목표 미달'

  console.log(`평가 ${ok.length}회 성공, ${failures.length}회 실패 · ${((Date.now() - started) / 1000).toFixed(0)}초\n`)
  console.log(`순서 정확도      ${pct(order)}  (목표 ${TARGETS.order * 100}% 이상) → ${mark(order, TARGETS.order)}`)
  console.log(`  좋음 > 보완 필요 ${pct(extremes ? extremesCorrect / extremes : null)}`)
  console.log(`반복 일치율      ${pct(agreement)}  (목표 ${TARGETS.agreement * 100}% 이상) → ${RUNS > 1 ? mark(agreement, TARGETS.agreement) : '2회 이상 실행 필요'}`)
  console.log(`판단 보류 비율   ${pct(undeterminedRate)}  (목표 ${TARGETS.undetermined * 100}% 이하) → ${mark(undeterminedRate, TARGETS.undetermined, true)}`)
  console.log(`인용 검증 통과율 ${pct(returned ? verified / returned : null)}  (AI 인용 ${returned}개 중 ${verified}개가 원문에 있음, 나머지는 서버가 버림)`)
  if (failures.length) console.log(`\n실패한 평가 예: ${failures.slice(0, 3).map(f => f.error).join(' / ')}`)

  console.log('\n세트별 문항 점수 비율 (좋음 / 보통 / 보완 필요, 1회차)')
  for (const row of orderDetail.filter(row => row.run === 0)) {
    const f = value => (value === null ? '—' : value.toFixed(2))
    console.log(`  ${row.set.padEnd(26)} ${f(row.good)} / ${f(row.fair)} / ${f(row.weak)}`)
  }

  const dir = path.join(__dirname, '..', 'eval', 'results')
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `consistency-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
  fs.writeFileSync(file, JSON.stringify({
    createdAt: new Date().toISOString(),
    runs: RUNS,
    targets: TARGETS,
    metrics: { order, extremes: extremes ? extremesCorrect / extremes : null, agreement, undeterminedRate, quotesReturned: returned, quotesVerified: verified },
    failures: failures.length,
    orderDetail,
    raw: ok
  }, null, 2))
  console.log(`\n자세한 결과: ${path.relative(process.cwd(), file)}`)
}

main()
