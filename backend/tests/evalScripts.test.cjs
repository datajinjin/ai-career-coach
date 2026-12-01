'use strict'
/*
 * 측정 스크립트 통합 테스트: 가짜 OpenAI 서버 + 서버(server.cjs) + eval:consistency --target resume + eval:agreement
 * 결과는 임시 폴더에 씁니다(EVAL_RESULTS_DIR).
 */
const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawn, execFileSync } = require('node:child_process')

const SERVER_PORT = 3459
const BACKEND = path.join(__dirname, '..')
const golden = require('../eval/resumeGoldenAnswers.json')

// 숫자가 많이 든 답변일수록 높은 판정을 주는 가짜 평가 (순서 정확도가 계산되는지만 확인)
function rawFor(input) {
  const text = input.sentences.map(s => s.text).join(' ')
  const digits = (text.match(/\d/g) || []).length
  const level = digits >= 6 ? '좋음' : digits >= 1 ? '보통' : '보완 필요'
  const first = input.sentences[0]
  return {
    criteria: input.applicableCriteria.map(id => ({ id, level, evidence: [{ sentence: first.id, quote: first.text.slice(0, 12) }], missing: level === '보완 필요' ? ['결과'] : [], reason: '이유', nextStep: '' })),
    star: { situation: { state: '없음', sentence: '', quote: '' }, task: { state: '없음', sentence: '', quote: '' }, action: { state: '없음', sentence: '', quote: '' }, result: { state: '없음', sentence: '', quote: '' } },
    oneFix: '', rewriteTemplate: ''
  }
}

let mock, child, dir
test.before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-results-'))
  mock = await new Promise(resolve => {
    const server = http.createServer((req, res) => {
      let body = ''
      req.on('data', c => { body += c })
      req.on('end', () => {
        const request = JSON.parse(body || '{}')
        const text = JSON.stringify(rawFor(JSON.parse(request.input)))
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ id: 'r', object: 'response', status: 'completed', model: request.model, output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text, annotations: [] }] }], usage: { input_tokens: 2000, output_tokens: 800, total_tokens: 2800 } }))
      })
    })
    server.listen(0, '127.0.0.1', () => resolve(server))
  })
  child = spawn(process.execPath, [path.join(BACKEND, 'server.cjs')], {
    env: { ...process.env, PORT: String(SERVER_PORT), OPENAI_API_KEY: 'test-key', OPENAI_BASE_URL: `http://127.0.0.1:${mock.address().port}/v1`, RESUME_EVALUATION_MODEL: 'mock-model' },
    stdio: 'ignore'
  })
  for (let i = 0; i < 50; i++) {
    try { await fetch(`http://localhost:${SERVER_PORT}/`); return } catch { await new Promise(r => setTimeout(r, 100)) }
  }
  throw new Error('서버가 시작되지 않았어요')
})
test.after(() => { child?.kill(); mock?.close(); fs.rmSync(dir, { recursive: true, force: true }) })

const run = (script, args) => new Promise((resolve, reject) => {
  const proc = spawn(process.execPath, [path.join(BACKEND, 'scripts', script), ...args], {
    cwd: BACKEND,
    env: { ...process.env, EVAL_RESULTS_DIR: dir, SMOKE_BASE_URL: `http://localhost:${SERVER_PORT}` }
  })
  let out = ''
  proc.stdout.on('data', d => { out += d })
  proc.stderr.on('data', d => { out += d })
  proc.on('close', code => (code === 0 ? resolve(out) : reject(new Error(out))))
})

test('일관성 측정(자기소개서): 요약 JSON·기준 판정 JSONL·최신 요약을 저장한다', async () => {
  const out = await run('evalConsistency.cjs', ['--target', 'resume', '--runs', '2'])
  assert.match(out, /자기소개서 루브릭 평가 일관성 측정/)
  assert.match(out, /평가 36회 성공, 0회 실패/)
  const files = fs.readdirSync(dir)
  assert.ok(files.some(f => /^consistency-resume-.*\.json$/.test(f)))
  const jsonl = files.find(f => /^judgments-resume-.*\.jsonl$/.test(f))
  const summary = JSON.parse(fs.readFileSync(path.join(dir, 'summary-resume-latest.json'), 'utf8'))
  const stamped = files.find(f => /^summary-resume-\d.*\.json$/.test(f))
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, stamped), 'utf8')), summary)

  assert.equal(summary.schemaVersion, 1)
  assert.equal(summary.kind, 'evaluation-consistency')
  assert.equal(summary.target, 'resume')
  assert.match(summary.date, /^\d{4}-\d{2}-\d{2}$/)
  assert.equal(summary.model, 'mock-model')
  assert.equal(summary.modelSource, 'response')
  assert.equal(summary.rubricVersion, 'resume-rubric-2026.12-v1')
  assert.deepEqual(summary.golden, { file: 'eval/resumeGoldenAnswers.json', version: 1, status: golden.status, sets: 6, answers: 18 })
  assert.equal(summary.runs, 2)
  assert.deepEqual(summary.evaluations, { planned: 36, succeeded: 36, failed: 0 })
  for (const key of ['orderAccuracy', 'extremeOrderAccuracy', 'repeatAgreement', 'undeterminedRate', 'quoteVerifiedRate', 'quoteRelocatedRate']) {
    assert.ok(key in summary.metrics, key)
  }
  assert.equal(summary.metrics.repeatAgreement, 1, '가짜 평가는 항상 같은 판정')
  assert.equal(summary.metrics.undeterminedRate, 0)
  assert.equal(summary.metrics.quoteVerifiedRate, 1)
  assert.equal(summary.metrics.quoteRelocatedRate, 0)
  assert.deepEqual(summary.tokens, { evaluations: 36, avgInput: 2000, avgOutput: 800 })
  assert.equal(summary.targetsNote, '목표값은 이 프로젝트가 정한 사전 기준이며 업계 표준이 아닙니다.')
  assert.ok(!JSON.stringify(summary).includes(golden.sets[0].variants[0].answer.slice(0, 20)), '요약에는 답변 원문을 넣지 않음')

  const lines = fs.readFileSync(path.join(dir, jsonl), 'utf8').trim().split('\n').map(l => JSON.parse(l))
  assert.equal(lines.length, 2 * 84, '2회 × 적용 기준 84개')
  assert.deepEqual(Object.keys(lines[0]).sort(), ['aiLevel', 'criterionId', 'evidence', 'intendedLevel', 'model', 'rubricVersion', 'run', 'runId', 'setId', 'target'].sort())
  assert.equal(lines[0].runId, summary.runId)
})

test('일치도: 기록표가 없으면 안내만, 있으면 평가자별·평가자끼리 일치도를 저장한다', async () => {
  const ratings = path.join(dir, 'ratings.csv')
  let out = await run('evalAgreement.cjs', ['--target', 'resume', '--ratings', ratings])
  assert.match(out, /아직 사람 평가 데이터가 없어요/)

  const template = fs.readFileSync(path.join(BACKEND, 'eval', 'humanRatings.resume.template.csv'), 'utf8').trim().split('\n')
  const header = template[0]
  const rows = template.slice(1)
  // R1은 의도한 수준을 그대로, R2는 모두 보통으로 판정
  const filled = [header,
    ...rows.map(r => { const c = r.split(','); c[5] = c[3]; return c.join(',') }),
    ...rows.map(r => { const c = r.split(','); c[0] = 'R2'; c[5] = '보통'; return c.join(',') })]
  fs.writeFileSync(ratings, filled.join('\n') + '\n')
  out = await run('evalAgreement.cjs', ['--target', 'resume', '--ratings', ratings])
  assert.match(out, /평가자 2명/)
  assert.match(out, /AI ↔ R1: 일치율/)
  assert.match(out, /R1 ↔ R2: 일치율 33\.3%/)
  const report = JSON.parse(fs.readFileSync(path.join(dir, 'agreement-resume-latest.json'), 'utf8'))
  assert.equal(report.kind, 'evaluation-agreement')
  assert.equal(report.raters, 2)
  assert.equal(report.rubricVersion, 'resume-rubric-2026.12-v1')
  assert.equal(report.aiVsRater.length, 2)
  assert.equal(report.raterVsRater[0].pairs, 84)
  assert.ok(Math.abs(report.raterVsRater[0].agreement - 1 / 3) < 1e-9)
  assert.equal(report.raterVsRater[0].weightedKappa, 0, 'R2가 한 수준만 쓰면 우연 수준(0)')
})
