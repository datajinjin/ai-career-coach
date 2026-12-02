'use strict'

/*
 * 측정 요약을 화면(평가 신뢰성·한계)에 게시합니다. (API 호출 없음)
 *
 *   npm run eval:publish -- --target resume        # eval/results/summary-resume-latest.json 게시
 *   npm run eval:publish -- --target all           # 자기소개서·면접 모두 (채용공고 요약이 있으면 함께)
 *   npm run eval:publish -- --target jobPosting    # 채용공고 측정(eval:posting) 요약 게시
 *   npm run eval:publish -- --target interview --from <요약 파일>
 *   npm run eval:publish -- --rebuild              # 게시본으로 화면용 데이터만 다시 만들기
 *
 * 1) 요약 형식을 검사하고, 측정 루브릭 버전이 지금 루브릭과 다르면 거부합니다(--allow-stale로 게시하면 화면에 표시).
 * 2) 화면에 필요한 필드만 eval/published/<target>.json 에 씁니다(커밋 대상, 답변 원문·원 응답 없음).
 *    같은 측정의 사람 평가 일치도(agreement-<target>-latest.json, aiRunId가 같을 때)가 있으면 함께 넣습니다.
 * 3) 게시본으로 front/src/data/evaluationReliability.json 을 다시 만듭니다(커밋 대상).
 * 화면 값은 이 스크립트로만 바꿉니다. 테스트가 게시본과 화면용 데이터가 맞는지 확인합니다.
 */
const fs = require('fs')
const path = require('path')
const { TARGETS, JOB_POSTING, validateSummary, validateAgreement, publishSummary, validateJobPostingSummary, publishJobPostingSummary, buildFrontData } = require('./lib/reliabilityData.cjs')

const BACKEND = path.join(__dirname, '..')
const RESULTS_DIR = process.env.EVAL_RESULTS_DIR || path.join(BACKEND, 'eval', 'results')
const PUBLISHED_DIR = process.env.EVAL_PUBLISHED_DIR || path.join(BACKEND, 'eval', 'published')
const FRONT_FILE = process.env.RELIABILITY_FRONT_FILE || path.join(BACKEND, '..', 'front', 'src', 'data', 'evaluationReliability.json')
const RUBRIC_FILES = { resume: 'resumeRubric.json', interview: 'interviewRubric.json' }

const argValue = name => {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'))
const writeJson = (file, value) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n') }

function currentRubricVersions() {
  return Object.fromEntries(TARGETS.map(target => [target, readJson(path.join(BACKEND, 'rubric', RUBRIC_FILES[target])).version]))
}

function readPublished() {
  const published = {}
  for (const target of [...TARGETS, JOB_POSTING]) {
    const file = path.join(PUBLISHED_DIR, `${target}.json`)
    published[target] = fs.existsSync(file) ? readJson(file) : null
  }
  return published
}

function rebuild() {
  const data = buildFrontData(readPublished(), currentRubricVersions())
  writeJson(FRONT_FILE, data)
  const shown = [...TARGETS, JOB_POSTING].map(target => `${target}: ${data.targets[target] ? `${data.targets[target].date} (${data.targets[target].rubricVersion})` : '없음'}`).join(' · ')
  console.log(`화면용 데이터: ${path.relative(process.cwd(), FRONT_FILE)} — ${shown}`)
}

// 채용공고 측정 요약: 사전 목표가 없고 지표가 달라 따로 검사·게시합니다. 평가 영향은 면접 루브릭으로 쟀습니다.
function publishJobPosting() {
  const from = argValue('--from') || path.join(RESULTS_DIR, `summary-${JOB_POSTING}-latest.json`)
  if (!fs.existsSync(from)) throw new Error(`측정 요약이 없어요: ${path.relative(process.cwd(), from)}\n  먼저 npm run eval:posting 으로 측정해 주세요.`)
  const summary = readJson(from)
  const errors = validateJobPostingSummary(summary)
  if (errors.length) throw new Error(`측정 요약 형식이 올바르지 않아요 (${JOB_POSTING}):\n  - ${errors.join('\n  - ')}`)
  const current = currentRubricVersions().interview
  if (summary.rubricVersion !== current && !process.argv.includes('--allow-stale')) {
    throw new Error(`측정 루브릭(${summary.rubricVersion})이 지금 면접 루브릭(${current})과 달라요. 다시 측정하거나 --allow-stale로 게시해 주세요(화면에 표시됨).`)
  }
  const published = publishJobPostingSummary(summary)
  writeJson(path.join(PUBLISHED_DIR, `${JOB_POSTING}.json`), published)
  const split = published.impactSplit
  console.log(`게시: eval/published/${JOB_POSTING}.json ← ${path.relative(process.cwd(), from)} (측정일 ${summary.date}, 모델 ${summary.model}, 공고 ${summary.golden.postings}개 × ${summary.runs}회)`)
  if (!split) console.warn('평가 영향의 직무 연결·그 밖의 기준 분모를 정하지 못해 화면에 분모 없이 표시돼요.')
  else if (split.derived) console.log(`  평가 영향 분모: 요약의 비율과 전체 건수로 계산(직무 연결 ${split.jobFit.compared}개, 그 밖의 기준 ${split.other.compared}개)`)
}

function publish(target) {
  if (target === JOB_POSTING) return publishJobPosting()
  const from = argValue('--from') || path.join(RESULTS_DIR, `summary-${target}-latest.json`)
  if (!fs.existsSync(from)) {
    throw new Error(`측정 요약이 없어요: ${path.relative(process.cwd(), from)}\n  먼저 npm run eval:consistency${target === 'interview' ? '' : ` -- --target ${target}`} 로 측정해 주세요.`)
  }
  const summary = readJson(from)
  const errors = validateSummary(summary, target)
  if (errors.length) throw new Error(`측정 요약 형식이 올바르지 않아요 (${target}):\n  - ${errors.join('\n  - ')}`)
  const current = currentRubricVersions()[target]
  if (summary.rubricVersion !== current && !process.argv.includes('--allow-stale')) {
    throw new Error(`측정 루브릭(${summary.rubricVersion})이 지금 루브릭(${current})과 달라요. 다시 측정하거나 --allow-stale로 게시해 주세요(화면에 표시됨).`)
  }

  let agreement = null
  const agreementFile = argValue('--agreement') || path.join(RESULTS_DIR, `agreement-${target}-latest.json`)
  if (fs.existsSync(agreementFile)) {
    const report = readJson(agreementFile)
    const problems = validateAgreement(report, target)
    if (problems.length) console.warn(`사람 평가 일치도 형식이 올바르지 않아 넣지 않아요: ${problems.join(', ')}`)
    else if (report.aiRunId !== summary.runId) console.warn(`사람 평가 일치도가 다른 측정(${report.aiRunId})과 비교한 결과라 넣지 않아요.`)
    else agreement = report
  }

  writeJson(path.join(PUBLISHED_DIR, `${target}.json`), publishSummary(summary, agreement))
  console.log(`게시: eval/published/${target}.json ← ${path.relative(process.cwd(), from)} (측정일 ${summary.date}, 모델 ${summary.model}, 기준 답변 ${summary.golden.answers}개 × ${summary.runs}회${agreement ? `, 사람 평가 ${agreement.raters}명` : ''})`)
}

function main() {
  if (!process.argv.includes('--rebuild')) {
    const target = argValue('--target') || 'resume'
    const hasJobSummary = fs.existsSync(path.join(RESULTS_DIR, `summary-${JOB_POSTING}-latest.json`))
    const list = target === 'all' ? [...TARGETS, ...(hasJobSummary ? [JOB_POSTING] : [])] : [target]
    if (!list.every(item => [...TARGETS, JOB_POSTING].includes(item))) throw new Error(`--target은 ${[...TARGETS, JOB_POSTING].join(', ')}, all 중 하나예요.`)
    if (target === 'all' && argValue('--from')) throw new Error('--from은 --target 하나와 함께 써 주세요.')
    for (const item of list) publish(item)
  }
  rebuild()
}

try {
  main()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
