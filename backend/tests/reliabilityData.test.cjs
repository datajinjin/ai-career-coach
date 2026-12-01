'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { validateSummary, validateAgreement, publishSummary, buildFrontData, TARGETS } = require('../scripts/lib/reliabilityData.cjs')

const BACKEND = path.join(__dirname, '..')
const rubricVersion = target => JSON.parse(fs.readFileSync(path.join(BACKEND, 'rubric', target === 'resume' ? 'resumeRubric.json' : 'interviewRubric.json'), 'utf8')).version

// 테스트용 요약 (값은 형식 확인용이며 실제 측정 결과가 아님)
const summaryFixture = (target = 'resume', extra = {}) => ({
  schemaVersion: 1, kind: 'evaluation-consistency', runId: `${target}-2026-12-01T01-02-03-004Z`, target,
  createdAt: '2026-12-01T01:02:03.004Z', date: '2026-12-01', model: 'test-model', modelSource: 'response', rubricVersion: rubricVersion(target),
  golden: { file: 'eval/x.json', version: 1, status: '초안 — 사람 검토 전', sets: 6, answers: 18 }, runs: 5,
  evaluations: { planned: 90, succeeded: 90, failed: 0 },
  metrics: { orderAccuracy: 0.5, extremeOrderAccuracy: 0.5, repeatAgreement: 0.5, undeterminedRate: 0.5, quoteVerifiedRate: 0.5, quoteRelocatedRate: null },
  counts: { orderPairs: 90, agreementKeys: 84, decidableCriteria: 420, undetermined: 210, quotesReturned: 100, quotesVerified: 50, quotesRelocated: null },
  targets: { orderAccuracy: 0.9, repeatAgreement: 0.8, undeterminedRateMax: 0.2 }, targetsMet: {}, targetsNote: '', tokens: null, durationSeconds: 1,
  files: { detail: 'eval/results/a.json', judgments: 'eval/results/b.jsonl' },
  ...extra
})
const agreementFixture = (runId, target = 'resume') => ({
  schemaVersion: 1, kind: 'evaluation-agreement', target, createdAt: '2026-12-02T00:00:00.000Z', rubricVersion: rubricVersion(target), model: 'test-model', aiRunId: runId, raters: 2,
  aiVsRater: [{ raterId: 'R1', pairs: 80, excluded: 4, agreement: 0.5, weightedKappa: 0.4 }, { raterId: 'R2', pairs: 80, excluded: 4, agreement: 0.5, weightedKappa: null }],
  raterVsRater: [{ raters: ['R1', 'R2'], pairs: 84, excluded: 0, agreement: 0.5, weightedKappa: 0.3 }]
})

test('요약 검사: 올바른 요약은 통과, 잘못된 값은 잡아냄', () => {
  assert.deepEqual(validateSummary(summaryFixture(), 'resume'), [])
  assert.deepEqual(validateSummary(summaryFixture('interview', { modelSource: 'server-env-default' }), 'interview'), [])
  assert.ok(validateSummary(summaryFixture(), 'interview').length > 0, 'target 다름')
  assert.ok(validateSummary(summaryFixture('resume', { metrics: { ...summaryFixture().metrics, orderAccuracy: 1.2 } }), 'resume').length > 0, '비율 범위')
  assert.ok(validateSummary(summaryFixture('resume', { counts: { ...summaryFixture().counts, quotesVerified: 101 } }), 'resume').length > 0, '확인 인용 > AI 인용')
  assert.ok(validateSummary(summaryFixture('resume', { model: 'sk-<script>' }), 'resume').length > 0, '모델 이름 형식')
  assert.ok(validateSummary(summaryFixture('resume', { evaluations: { planned: 90, succeeded: 80, failed: 0 } }), 'resume').length > 0, '평가 수 합계')
  assert.ok(validateSummary(null, 'resume').length > 0)
})

test('게시본: 허용한 필드만 옮기고, 원문·원 응답·파일 경로는 넣지 않음', () => {
  const summary = summaryFixture('resume', { raw: [{ answer: '답변 원문입니다' }], orderDetail: [{}], secret: 'sk-test' })
  const published = publishSummary(summary)
  const text = JSON.stringify(published)
  assert.deepEqual(Object.keys(published).sort(), ['agreement', 'counts', 'createdAt', 'date', 'evaluations', 'golden', 'metrics', 'model', 'modelSource', 'rubricVersion', 'runId', 'runs', 'schemaVersion', 'target', 'targets', 'tokens'].sort())
  for (const word of ['답변 원문', 'sk-test', 'eval/results', 'orderDetail', 'durationSeconds', 'targetsNote']) assert.ok(!text.includes(word), word)
  assert.equal(published.tokens, null)
  assert.deepEqual(publishSummary(summaryFixture('resume', { tokens: { evaluations: 90, avgInput: 10, avgOutput: 5, extra: 1 } })).tokens, { evaluations: 90, avgInput: 10, avgOutput: 5 })
  assert.ok(validateSummary(summaryFixture('resume', { tokens: { evaluations: 90, avgInput: 1.5, avgOutput: 5 } }), 'resume').length > 0, '토큰은 정수')
  assert.equal(published.agreement, null)
  const withAgreement = publishSummary(summary, { ...agreementFixture(summary.runId), extra: '이름' })
  assert.equal(withAgreement.agreement.raters, 2)
  assert.ok(!JSON.stringify(withAgreement).includes('이름'))
})

test('일치도 검사: 평가자는 익명 번호(R1)만', () => {
  assert.deepEqual(validateAgreement(agreementFixture('x'), 'resume'), [])
  const named = agreementFixture('x'); named.aiVsRater[0].raterId = '홍길동'
  assert.ok(validateAgreement(named, 'resume').length > 0)
})

test('화면용 데이터: 버린 인용 수·사전 목표 충족·루브릭 버전 일치를 계산', () => {
  const resume = publishSummary(summaryFixture('resume', { metrics: { ...summaryFixture().metrics, orderAccuracy: 0.95, repeatAgreement: 0.7, undeterminedRate: 0.1 } }))
  const data = buildFrontData({ resume, interview: null }, { resume: resume.rubricVersion, interview: 'x' })
  assert.equal(data.targets.interview, null)
  const r = data.targets.resume
  assert.equal(r.droppedQuotes, 50)
  assert.deepEqual(r.targetsMet, { orderAccuracy: true, repeatAgreement: false, undeterminedRate: true })
  assert.equal(r.rubricMatches, true)
  assert.equal(buildFrontData({ resume, interview: null }, { resume: 'new-version' }).targets.resume.rubricMatches, false)
})

test('커밋된 화면용 데이터는 게시본으로 다시 만든 결과와 같다 (손으로 고친 값 없음)', () => {
  const published = {}
  for (const target of TARGETS) {
    const file = path.join(BACKEND, 'eval', 'published', `${target}.json`)
    published[target] = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null
    if (published[target]) {
      assert.equal(published[target].target, target)
      assert.deepEqual(published[target], publishSummary(published[target], published[target].agreement), `${target} 게시본에 허용하지 않은 필드`)
    }
  }
  const committed = JSON.parse(fs.readFileSync(path.join(BACKEND, '..', 'front', 'src', 'data', 'evaluationReliability.json'), 'utf8'))
  assert.deepEqual(committed, buildFrontData(published, { resume: rubricVersion('resume'), interview: rubricVersion('interview') }))
})

test('eval:publish: 요약 게시·버전 다르면 거부·--allow-stale·같은 측정의 일치도만 포함·--rebuild', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-'))
  const env = { ...process.env, EVAL_RESULTS_DIR: path.join(dir, 'results'), EVAL_PUBLISHED_DIR: path.join(dir, 'published'), RELIABILITY_FRONT_FILE: path.join(dir, 'front.json') }
  const run = (...args) => spawnSync(process.execPath, [path.join(BACKEND, 'scripts', 'evalPublish.cjs'), ...args], { env, encoding: 'utf8' })
  try {
    fs.mkdirSync(env.EVAL_RESULTS_DIR)
    let r = run('--target', 'resume')
    assert.equal(r.status, 1); assert.match(r.stderr, /측정 요약이 없어요/)

    const resume = summaryFixture('resume')
    fs.writeFileSync(path.join(env.EVAL_RESULTS_DIR, 'summary-resume-latest.json'), JSON.stringify(resume))
    fs.writeFileSync(path.join(env.EVAL_RESULTS_DIR, 'agreement-resume-latest.json'), JSON.stringify(agreementFixture('다른-측정')))
    r = run('--target', 'resume')
    assert.equal(r.status, 0, r.stderr)
    assert.match(r.stderr, /다른 측정/)
    let front = JSON.parse(fs.readFileSync(env.RELIABILITY_FRONT_FILE, 'utf8'))
    assert.equal(front.targets.resume.date, '2026-12-01'); assert.equal(front.targets.resume.agreement, null); assert.equal(front.targets.interview, null)

    fs.writeFileSync(path.join(env.EVAL_RESULTS_DIR, 'agreement-resume-latest.json'), JSON.stringify(agreementFixture(resume.runId)))
    r = run('--target', 'resume')
    front = JSON.parse(fs.readFileSync(env.RELIABILITY_FRONT_FILE, 'utf8'))
    assert.equal(front.targets.resume.agreement.raters, 2, '같은 측정의 일치도는 포함')

    const stale = summaryFixture('interview', { rubricVersion: 'rubric-old', modelSource: 'server-env-default' })
    const staleFile = path.join(dir, 'old.json'); fs.writeFileSync(staleFile, JSON.stringify(stale))
    r = run('--target', 'interview', '--from', staleFile)
    assert.equal(r.status, 1); assert.match(r.stderr, /지금 루브릭/)
    r = run('--target', 'interview', '--from', staleFile, '--allow-stale')
    assert.equal(r.status, 0, r.stderr)
    front = JSON.parse(fs.readFileSync(env.RELIABILITY_FRONT_FILE, 'utf8'))
    assert.equal(front.targets.interview.rubricMatches, false)
    assert.equal(front.targets.resume.date, '2026-12-01', '다른 대상 게시본은 그대로')

    fs.writeFileSync(path.join(env.EVAL_RESULTS_DIR, 'summary-resume-latest.json'), JSON.stringify({ ...resume, target: 'interview' }))
    r = run('--target', 'resume')
    assert.equal(r.status, 1); assert.match(r.stderr, /형식이 올바르지 않아요/)

    fs.rmSync(env.RELIABILITY_FRONT_FILE)
    r = run('--rebuild')
    assert.equal(r.status, 0)
    assert.ok(fs.existsSync(env.RELIABILITY_FRONT_FILE))
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
