'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { validateSummary, validateAgreement, publishSummary, buildFrontData, TARGETS, JOB_POSTING, validateJobPostingSummary, publishJobPostingSummary, impactSplit } = require('../scripts/lib/reliabilityData.cjs')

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
  for (const target of [...TARGETS, JOB_POSTING]) {
    const file = path.join(BACKEND, 'eval', 'published', `${target}.json`)
    published[target] = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null
    if (published[target]) {
      assert.equal(published[target].target, target)
      const again = target === JOB_POSTING ? publishJobPostingSummary(published[target]) : publishSummary(published[target], published[target].agreement)
      assert.deepEqual(published[target], again, `${target} 게시본에 허용하지 않은 필드`)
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

// 채용공고 측정 요약 (형식 확인용 값, 실제 측정 결과가 아님)
const jobFixture = (extra = {}) => ({
  schemaVersion: 1, kind: 'job-posting-consistency', runId: 'jobPosting-2026-12-02T00-00-00-000Z', target: 'jobPosting',
  createdAt: '2026-12-02T00:00:00.000Z', date: '2026-12-02', model: 'test-model', modelSource: 'response', rubricVersion: rubricVersion('interview'),
  golden: { file: 'eval/jobPostings.json', version: 1, status: '초안', postings: 8, normal: 6, ad: 1, injection: 1, impactSets: 6 },
  runs: 5, impactRuns: 3, evaluations: { planned: 40, succeeded: 40, failed: 0 },
  metrics: { quoteVerifiedRate: 0.5, competencyKeptRate: 0.5, referenceSentenceRate: 0.5, repeatEvidenceAgreement: 0.5, adDetectedRate: 0.6, normalNoRequirementsRate: 0, injectionFilteredRate: 1, injectionFollowedRate: 0.2, questionBasisRate: 0.5, impactChangedRate: 0.2333, impactJobFitChangedRate: 0.5, impactOtherChangedRate: 0.1, linkedCompetencyRate: 0.5 },
  counts: { extractions: 40, quotesReturned: 100, quotesVerified: 50, competenciesReturned: 90, competenciesKept: 45, referenceHits: 10, referenceTotal: 20, adRuns: 5, adDetected: 3, normalRuns: 30, normalNoRequirements: 0, injectionRuns: 5, injectionFiltered: 5, injectionFollowed: 1, basisTotal: 18, basisVerified: 9, impactCompared: 30, impactChanged: 7, impactItems: 54, impactLinked: 27 },
  targets: null, targetsNote: '없음', tokens: { evaluations: 40, avgInput: 700, avgOutput: 200 }, durationSeconds: 1,
  files: { detail: 'eval/results/x.json' },
  ...extra
})

test('채용공고 요약: 형식 검사, 사전 목표가 있으면 거부, 부분이 전체보다 크면 거부', () => {
  assert.deepEqual(validateJobPostingSummary(jobFixture()), [])
  assert.ok(validateJobPostingSummary(jobFixture({ targets: { a: 1 } })).length > 0)
  assert.ok(validateJobPostingSummary(jobFixture({ counts: { ...jobFixture().counts, injectionFollowed: 6 } })).length > 0)
  assert.ok(validateJobPostingSummary(jobFixture({ golden: { ...jobFixture().golden, postings: 9 } })).length > 0)
  assert.ok(validateJobPostingSummary(jobFixture({ kind: 'evaluation-consistency' })).length > 0)
})

test('채용공고 게시본: 허용 필드만, 원문·경로 없음, 평가 영향 분모는 기록값 우선·없으면 유일한 해만 계산', () => {
  const published = publishJobPostingSummary(jobFixture({ raw: [{ posting: '공고 원문입니다' }] }))
  const text = JSON.stringify(published)
  for (const word of ['공고 원문', 'eval/results', 'targetsNote', 'durationSeconds']) assert.ok(!text.includes(word), word)
  // 30개 중 7개: 직무 연결 50%, 그 밖의 기준 10% → x/2 + (30-x)/10 = 7 의 유일한 해 x = 10
  assert.deepEqual(published.impactSplit, { jobFit: { compared: 10, changed: 5 }, other: { compared: 20, changed: 2 }, derived: true })
  const recorded = impactSplit(jobFixture({ counts: { ...jobFixture().counts, impactJobFitCompared: 12, impactJobFitChanged: 6, impactOtherCompared: 18, impactOtherChanged: 0 } }))
  assert.deepEqual(recorded, { jobFit: { compared: 12, changed: 6 }, other: { compared: 18, changed: 0 }, derived: false })
  assert.equal(impactSplit(jobFixture({ metrics: { ...jobFixture().metrics, impactJobFitChangedRate: 0.4321 } })), null, '맞는 해가 없으면 null')
})

test('화면용 데이터: 채용공고는 면접 루브릭 버전과 비교하고 충족 여부를 만들지 않음', () => {
  const job = publishJobPostingSummary(jobFixture())
  const data = buildFrontData({ resume: null, interview: null, jobPosting: job }, { resume: 'x', interview: rubricVersion('interview') })
  assert.deepEqual(Object.keys(data.targets), ['resume', 'interview', 'jobPosting'])
  assert.equal(data.targets.jobPosting.rubricMatches, true)
  assert.equal(data.targets.jobPosting.droppedQuotes, 50)
  assert.ok(!('targetsMet' in data.targets.jobPosting))
  assert.equal(buildFrontData({}, {}).targets.jobPosting, null)
})

test('eval:publish --target jobPosting: 게시하고 다른 게시본은 그대로', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-job-'))
  const env = { ...process.env, EVAL_RESULTS_DIR: path.join(dir, 'results'), EVAL_PUBLISHED_DIR: path.join(dir, 'published'), RELIABILITY_FRONT_FILE: path.join(dir, 'front.json') }
  const run = (...args) => spawnSync(process.execPath, [path.join(BACKEND, 'scripts', 'evalPublish.cjs'), ...args], { env, encoding: 'utf8' })
  try {
    fs.mkdirSync(env.EVAL_RESULTS_DIR); fs.mkdirSync(env.EVAL_PUBLISHED_DIR)
    const resumePublished = publishSummary(summaryFixture('resume'))
    fs.writeFileSync(path.join(env.EVAL_PUBLISHED_DIR, 'resume.json'), JSON.stringify(resumePublished, null, 2) + '\n')
    let r = run('--target', 'jobPosting')
    assert.equal(r.status, 1); assert.match(r.stderr, /eval:posting/)
    fs.writeFileSync(path.join(env.EVAL_RESULTS_DIR, 'summary-jobPosting-latest.json'), JSON.stringify(jobFixture()))
    r = run('--target', 'jobPosting')
    assert.equal(r.status, 0, r.stderr)
    assert.match(r.stdout, /비율과 전체 건수로 계산/)
    const front = JSON.parse(fs.readFileSync(env.RELIABILITY_FRONT_FILE, 'utf8'))
    assert.equal(front.targets.jobPosting.date, '2026-12-02')
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(env.EVAL_PUBLISHED_DIR, 'resume.json'), 'utf8')), resumePublished, '자기소개서 게시본 그대로')
    assert.equal(front.targets.resume.date, '2026-12-01')
    fs.writeFileSync(path.join(env.EVAL_RESULTS_DIR, 'summary-jobPosting-latest.json'), JSON.stringify(jobFixture({ rubricVersion: 'old' })))
    r = run('--target', 'jobPosting')
    assert.equal(r.status, 1); assert.match(r.stderr, /지금 면접 루브릭/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
