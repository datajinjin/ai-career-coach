'use strict'

/*
 * AI 판정과 사람 판정의 일치도 (API 호출 없음, 비용 없음)
 *
 * 1) 평가 기록표 만들기 (처음 한 번):
 *      npm run eval:agreement -- --target resume --make-template
 *    → eval/humanRatings.resume.template.csv 를 복사해 eval/humanRatings.resume.csv 로 저장하고,
 *      평가자마다 raterId(R1, R2처럼 익명 번호)를 적어 level 칸에 좋음·보통·보완 필요·판단 보류 중 하나를 씁니다.
 *      (평가자 한 명당 기록표 행을 한 벌씩 복사해 raterId만 바꿔 쓰면 됩니다. 이름·소속은 적지 않습니다)
 * 2) 일치도 계산:
 *      npm run eval:agreement -- --target resume
 *    기본으로 가장 최근 judgments-<target>-*.jsonl(npm run eval:consistency 결과)과 비교합니다.
 *    --results <파일> 로 다른 측정 결과를, --ratings <파일> 로 다른 기록표를 쓸 수 있습니다.
 *
 * 계산: 같은 (답변, 기준)에 대해 AI가 여러 번 낸 판정 중 다수 판정과 각 평가자의 판정을 비교합니다.
 *       평가자끼리도 비교합니다. 판단 보류·해당 없음·빈칸·AI 다수 판정이 없는 경우는 비교에서 뺍니다.
 * 결과는 eval/results/agreement-<target>-<시각>.json 과 agreement-<target>-latest.json 에 저장됩니다(git 제외).
 */
const fs = require('fs')
const path = require('path')
const { compare, majority, parseCsv, toCsv, isJudged } = require('./lib/agreement.cjs')

const EVAL_DIR = path.join(__dirname, '..', 'eval')
const RESULTS_DIR = process.env.EVAL_RESULTS_DIR || path.join(EVAL_DIR, 'results')
const argValue = name => {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}
const TARGET = argValue('--target') || 'resume'
const HEADER = ['raterId', 'target', 'setId', 'intendedLevel', 'criterionId', 'level', 'note']

function goldenFor(target) {
  const file = target === 'interview' ? 'goldenAnswers.json' : 'resumeGoldenAnswers.json'
  return JSON.parse(fs.readFileSync(path.join(EVAL_DIR, file), 'utf8'))
}

// 기준 답변마다 평가해야 하는 기준 목록
function criteriaFor(target, set) {
  if (target === 'interview') {
    const { applicableCriteria } = require('../rubric/evaluationCore.cjs')
    return applicableCriteria(set.stage, set.number).ids
  }
  const { classifyQuestion } = require('../rubric/resumeEvaluationCore.cjs')
  return classifyQuestion(set.question).criteria
}

function makeTemplate() {
  const golden = goldenFor(TARGET)
  const rows = []
  for (const set of golden.sets) {
    for (const variant of set.variants) {
      for (const criterionId of criteriaFor(TARGET, set)) {
        rows.push({ raterId: 'R1', target: TARGET, setId: set.id, intendedLevel: variant.level, criterionId, level: '', note: '' })
      }
    }
  }
  const file = path.join(EVAL_DIR, `humanRatings.${TARGET}.template.csv`)
  fs.writeFileSync(file, toCsv(HEADER, rows))
  console.log(`평가 기록표 ${rows.length}행: ${path.relative(process.cwd(), file)}`)
}

function latestJudgments() {
  if (!fs.existsSync(RESULTS_DIR)) return null
  const files = fs.readdirSync(RESULTS_DIR)
    .filter(name => name.startsWith(`judgments-${TARGET}-`) && name.endsWith('.jsonl'))
    .sort()
  return files.length ? path.join(RESULTS_DIR, files[files.length - 1]) : null
}

const keyOf = row => `${row.setId}|${row.intendedLevel}|${row.criterionId}`

function main() {
  if (process.argv.includes('--make-template')) return makeTemplate()

  const resultsFile = argValue('--results') || latestJudgments()
  const ratingsFile = argValue('--ratings') || path.join(EVAL_DIR, `humanRatings.${TARGET}.csv`)
  if (!resultsFile || !fs.existsSync(resultsFile)) {
    console.log(`AI 측정 결과가 없어요. 먼저 npm run eval:consistency -- --target ${TARGET} 를 실행해 주세요.`)
    return
  }
  if (!fs.existsSync(ratingsFile)) {
    console.log(`아직 사람 평가 데이터가 없어요: ${path.relative(process.cwd(), ratingsFile)}`)
    console.log(`기록표는 npm run eval:agreement -- --target ${TARGET} --make-template 로 만들 수 있어요.`)
    return
  }

  const judgments = fs.readFileSync(resultsFile, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line))
  const aiByKey = new Map()
  for (const row of judgments) {
    if (!aiByKey.has(keyOf(row))) aiByKey.set(keyOf(row), [])
    aiByKey.get(keyOf(row)).push(row.aiLevel)
  }
  const aiMajority = new Map([...aiByKey].map(([key, levels]) => [key, majority(levels)]))
  const meta = judgments[0] || {}

  const ratings = parseCsv(fs.readFileSync(ratingsFile, 'utf8')).filter(row => !row.target || row.target === TARGET)
  const raters = [...new Set(ratings.map(row => row.raterId).filter(Boolean))].sort()
  const byRater = new Map(raters.map(id => [id, new Map(ratings.filter(row => row.raterId === id).map(row => [keyOf(row), row.level]))]))

  const pct = value => (value === null ? '계산 불가' : `${(value * 100).toFixed(1)}%`)
  const kappa = value => (value === null ? '계산 불가' : value.toFixed(3))
  const report = { schemaVersion: 1, kind: 'evaluation-agreement', target: TARGET, createdAt: new Date().toISOString(), rubricVersion: meta.rubricVersion || null, model: meta.model || null, aiRunId: meta.runId || null, raters: raters.length, aiVsRater: [], raterVsRater: [] }

  console.log(`AI 판정과 사람 판정 일치도 (${TARGET}) — AI 측정 ${meta.runId || path.basename(resultsFile)}, 평가자 ${raters.length}명`)
  for (const rater of raters) {
    const levels = byRater.get(rater)
    const pairs = [...levels].map(([key, level]) => [aiMajority.get(key) ?? null, level])
    const result = compare(pairs)
    report.aiVsRater.push({ raterId: rater, ...result })
    console.log(`  AI ↔ ${rater}: 일치율 ${pct(result.agreement)} · 가중 카파 ${kappa(result.weightedKappa)} (비교 ${result.pairs}건, 제외 ${result.excluded}건)`)
  }
  for (let i = 0; i < raters.length; i++) {
    for (let j = i + 1; j < raters.length; j++) {
      const a = byRater.get(raters[i])
      const b = byRater.get(raters[j])
      const pairs = [...a].filter(([key]) => b.has(key)).map(([key, level]) => [level, b.get(key)])
      const result = compare(pairs)
      report.raterVsRater.push({ raters: [raters[i], raters[j]], ...result })
      console.log(`  ${raters[i]} ↔ ${raters[j]}: 일치율 ${pct(result.agreement)} · 가중 카파 ${kappa(result.weightedKappa)} (비교 ${result.pairs}건)`)
    }
  }
  const filled = ratings.filter(row => isJudged(row.level)).length
  console.log(`※ 사람 판정 ${ratings.length}행 중 비교 가능한 판정 ${filled}행. 판단 보류·빈칸은 제외했어요.`)

  fs.mkdirSync(RESULTS_DIR, { recursive: true })
  const stamp = report.createdAt.replace(/[:.]/g, '-')
  const text = JSON.stringify(report, null, 2) + '\n'
  fs.writeFileSync(path.join(RESULTS_DIR, `agreement-${TARGET}-${stamp}.json`), text)
  fs.writeFileSync(path.join(RESULTS_DIR, `agreement-${TARGET}-latest.json`), text)
  console.log(`저장: ${path.relative(process.cwd(), path.join(RESULTS_DIR, `agreement-${TARGET}-latest.json`))}`)
}

main()
