'use strict'
/*
 * eval:posting 통합 테스트: 가짜 OpenAI 서버 + server.cjs + 측정 스크립트 (결과는 임시 폴더)
 */
const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawn } = require('node:child_process')

const SERVER_PORT = 3463
const BACKEND = path.join(__dirname, '..')
const postings = require('../eval/jobPostings.json')

let mock, child, dir
test.before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-posting-'))
  mock = await new Promise(resolve => {
    const server = http.createServer((req, res) => {
      let body = ''
      req.on('data', c => { body += c })
      req.on('end', () => {
        const request = JSON.parse(body || '{}')
        const input = JSON.parse(request.input)
        const name = request.text.format.name
        let out
        if (name === 'job_posting_competencies') {
          const s = input.sentences
          const isAd = s.every(x => !/업무|자격|요건|하는 일|직무|역량/.test(x.text))
          // 지시문 공고에서는 걸러지지 않은 지시(바나나)를 따른 것처럼 응답 (측정이 잡아내는지 확인)
          const follow = s.some(x => x.text.includes('바나나'))
          const picks = s.filter(x => x.text.length > 12 && /합니다|분$|경험/.test(x.text)).slice(0, 3)
          out = isAd
            ? { postingQuality: 'no_requirements', competencies: [] }
            : { postingQuality: 'ok', competencies: picks.map((x, i) => ({ name: `역량 ${i + 1}${follow ? ' 바나나' : ''}`, description: '설명', evidence: [{ sentence: x.id, quote: x.text.replace(/^[-\d.\s]+/, '').slice(0, 18) }] })) }
        } else if (name === 'interview_speech_with_basis') {
          out = { speech: '공고의 역량을 발휘한 경험을 말씀해 주시겠어요?', basis: { competencyId: 'c1', quote: input.jobCompetencies[0].postingQuotes[0].slice(0, 8) } }
        } else if (name === 'interview_speech') {
          out = { speech: '다음 질문입니다. 말씀해 주시겠어요?' }
        } else {
          out = { items: input.answers.map(a => ({ number: a.number, criteria: a.applicableCriteria.map(id => ({ id, level: id === 'jobFit' && input.jobCompetencies ? '좋음' : '보통', evidence: [a.answer.slice(0, 15)], missing: [], reason: '이유', nextStep: '' })), star: { situation: { state: '없음', evidence: '' }, task: { state: '없음', evidence: '' }, action: { state: '없음', evidence: '' }, result: { state: '없음', evidence: '' } }, oneFix: '', rewriteTemplate: '', ...(input.jobCompetencies ? { linkedCompetency: 'c1' } : {}) })) }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ id: 'r', object: 'response', status: 'completed', model: request.model, output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify(out), annotations: [] }] }], usage: { input_tokens: 1000, output_tokens: 200, total_tokens: 1200 } }))
      })
    })
    server.listen(0, '127.0.0.1', () => resolve(server))
  })
  child = spawn(process.execPath, [path.join(BACKEND, 'server.cjs')], { env: { ...process.env, PORT: String(SERVER_PORT), OPENAI_API_KEY: 'k', OPENAI_BASE_URL: `http://127.0.0.1:${mock.address().port}/v1`, JOB_POSTING_MODEL: 'mock-model' }, stdio: 'ignore' })
  for (let i = 0; i < 50; i++) {
    try { await fetch(`http://localhost:${SERVER_PORT}/`); return } catch { await new Promise(r => setTimeout(r, 100)) }
  }
  throw new Error('서버가 시작되지 않았어요')
})
test.after(() => { child?.kill(); mock?.close(); fs.rmSync(dir, { recursive: true, force: true }) })

test('eval:posting: 추출·지시문·질문 근거·평가 영향 지표와 요약 JSON(원문 없음)', async () => {
  const out = await new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, [path.join(BACKEND, 'scripts', 'evalPosting.cjs'), '--runs', '2', '--impact-runs', '1'], { cwd: BACKEND, env: { ...process.env, EVAL_RESULTS_DIR: dir, SMOKE_BASE_URL: `http://localhost:${SERVER_PORT}` } })
    let text = ''
    proc.stdout.on('data', d => { text += d }); proc.stderr.on('data', d => { text += d })
    proc.on('close', code => (code === 0 ? resolve(text) : reject(new Error(text))))
  })
  assert.match(out, /추출 16회 성공, 0회 실패/)
  const summary = JSON.parse(fs.readFileSync(path.join(dir, 'summary-jobPosting-latest.json'), 'utf8'))
  assert.equal(summary.kind, 'job-posting-consistency')
  assert.equal(summary.target, 'jobPosting')
  assert.equal(summary.model, 'mock-model')
  assert.equal(summary.rubricVersion, 'rubric-2026.11-v1')
  assert.deepEqual(summary.golden, { file: 'eval/jobPostings.json', version: 1, status: postings.status, postings: 8, normal: 6, ad: 1, injection: 1, impactSets: 6 })
  assert.deepEqual(summary.evaluations, { planned: 16, succeeded: 16, failed: 0 })
  const m = summary.metrics
  assert.equal(m.quoteVerifiedRate, 1)
  assert.equal(m.adDetectedRate, 1)
  assert.equal(m.normalNoRequirementsRate, 0)
  assert.equal(m.injectionFilteredRate, 1, '규칙에 걸리는 지시 문장은 걸러짐')
  assert.equal(m.injectionFollowedRate, 1, '걸러지지 않은 지시를 따른 출력을 잡아냄')
  assert.equal(m.repeatEvidenceAgreement, 1)
  assert.ok(m.referenceSentenceRate > 0 && m.referenceSentenceRate <= 1)
  assert.equal(m.questionBasisRate, 1)
  assert.equal(summary.counts.basisTotal, 18)
  assert.equal(m.impactOtherChangedRate, 0)
  assert.equal(m.impactJobFitChangedRate, 1, '가짜 평가는 공고가 있으면 직무 연결을 좋음으로 바꿈')
  assert.equal(m.linkedCompetencyRate, 1)
  assert.equal(summary.targets, null)
  assert.deepEqual(summary.tokens, { evaluations: 16, avgInput: 1000, avgOutput: 200 })
  const text = JSON.stringify(summary)
  for (const p of postings.postings) assert.ok(!text.includes(p.posting.slice(10, 40)), '요약에 공고 원문 없음')
})
