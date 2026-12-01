'use strict'
/*
 * POST /api/resume/evaluate 통합 테스트
 * 실제 OpenAI 대신 가짜 응답 서버를 띄우고(OPENAI_BASE_URL), 서버(server.cjs)를 자식 프로세스로 실행합니다.
 * 회사 이름으로 가짜 서버의 동작을 고릅니다.
 */
const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const path = require('node:path')
const { spawn } = require('node:child_process')

const SERVER_PORT = 3458
const ANSWER = '저는 데이터로 고객 경험을 개선하는 분석가가 되고 싶어 지원했습니다. 학교 프로젝트에서 설문 응답 1,200건을 정리했습니다. 응답 문항을 다시 설계했습니다.\n그 결과 응답률이 12%p 올랐습니다. 입사 후에는 고객 이탈 지표를 먼저 분석하겠습니다.'
const QUESTION = '팀으로 문제를 해결한 경험을 작성해 주세요.'

let calls = []
let badJsonOnce = true

function rawFor(input, mode) {
  const s = id => input.sentences.find(x => x.id === id) || input.sentences[0]
  const quoteOf = (id, n) => (mode === 'fake' ? '지어낸 인용 문장입니다 정말로' : s(id).text.slice(0, n))
  return {
    criteria: input.applicableCriteria.map(id => id === 'clarity'
      ? { id, level: '보완 필요', evidence: [], missing: ['문단 요지'], reason: '요지가 섞여 있어요', nextStep: '한 문단에 요지 하나만 두세요' }
      : { id, level: '좋음', evidence: [{ sentence: id === 'result' ? 's9' : 's2', quote: id === 'result' ? '응답률이 12%p 올랐습니다' : quoteOf('s2', 20) }], missing: [], reason: '좋아요', nextStep: '무시' }),
    star: {
      situation: { state: '있음', sentence: 's2', quote: quoteOf('s2', 15) },
      task: { state: '없음', sentence: '', quote: '' },
      action: { state: '있음', sentence: 's3', quote: mode === 'fake' ? '없는 행동 문장입니다' : '응답 문항을 다시 설계했습니다' },
      result: { state: '부족', sentence: '', quote: '' }
    },
    oneFix: '과제를 한 문장으로 써 보세요',
    rewriteTemplate: '저는 [직접 한 일]을 해서 [확인한 변화]를 만들었습니다.'
  }
}

function startMock() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      let body = ''
      req.on('data', c => { body += c })
      req.on('end', () => {
        const request = JSON.parse(body || '{}')
        const input = JSON.parse(request.input || '{}')
        calls.push({ company: input.company, model: request.model, maxTokens: request.max_output_tokens, store: request.store, input, schema: request.text?.format?.name })
        const send = (status, obj) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)) }
        if (input.company === 'MOCK_429') return send(429, { error: { message: 'rate limit', type: 'rate_limit' } })
        if (input.company === 'MOCK_500') return send(500, { error: { message: 'boom' } })
        let text
        if (input.company === 'MOCK_BADJSON_ONCE' && badJsonOnce) { badJsonOnce = false; text = '{ "criteria": [ 깨진 JSON' } else {
          text = JSON.stringify(rawFor(input, input.company === 'MOCK_FAKEQUOTE' ? 'fake' : 'ok'))
        }
        send(200, {
          id: 'resp_mock', object: 'response', status: 'completed', model: request.model,
          output: [{ type: 'message', id: 'msg_mock', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text, annotations: [] }] }],
          usage: { input_tokens: 1234, output_tokens: 567, total_tokens: 1801 }
        })
      })
    })
    server.listen(0, '127.0.0.1', () => resolve(server))
  })
}

let mock, child
test.before(async () => {
  mock = await startMock()
  child = spawn(process.execPath, [path.join(__dirname, '..', 'server.cjs')], {
    env: { ...process.env, PORT: String(SERVER_PORT), OPENAI_API_KEY: 'test-key', OPENAI_BASE_URL: `http://127.0.0.1:${mock.address().port}/v1`, RESUME_EVALUATION_MODEL: '' },
    stdio: 'ignore'
  })
  for (let i = 0; i < 50; i++) {
    try { await fetch(`http://localhost:${SERVER_PORT}/`); return } catch { await new Promise(r => setTimeout(r, 100)) }
  }
  throw new Error('서버가 시작되지 않았어요')
})
test.after(() => { child?.kill(); mock?.close() })

const post = (company, extra = {}) => fetch(`http://localhost:${SERVER_PORT}/api/resume/evaluate`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ company, position: '데이터 분석', question: QUESTION, answer: `  ${ANSWER}  `, ...extra })
}).then(async r => ({ status: r.status, body: await r.json() }))

test('정상: 문장 번호를 붙여 한 번 호출하고, 인용 위치는 trim된 답변 기준으로 검증', async () => {
  calls = []
  const { status, body } = await post('MOCK_OK')
  assert.equal(status, 200)
  assert.equal(calls.length, 1)
  const call = calls[0]
  assert.equal(call.model, 'gpt-6-luna')
  assert.equal(call.store, false)
  assert.equal(call.maxTokens, 3000)
  assert.equal(call.schema, 'resume_rubric_evaluation')
  assert.equal(call.input.sentences.length, 5)
  assert.deepEqual(call.input.sentences[0], { id: 's1', text: '저는 데이터로 고객 경험을 개선하는 분석가가 되고 싶어 지원했습니다.' })
  assert.equal(call.input.answer, undefined, '답변 원문 대신 문장 목록만 보냄')
  assert.equal(call.input.questionType, '경험')
  assert.equal(call.input.starApplies, true)

  const ev = body.evaluation
  assert.equal(ev.version, 1)
  assert.equal(ev.rubricVersion, 'resume-rubric-2026.12-v1')
  assert.deepEqual(ev.questionType.ids, ['experience'])
  assert.equal(ev.answerLength, ANSWER.length)
  assert.match(ev.answerHash, /^[0-9a-f]{8}$/)
  assert.equal(ev.item.status, 'done')
  assert.equal(ev.item.criteria.length, 5)
  for (const c of ev.item.criteria) for (const e of c.evidence) assert.equal(ANSWER.slice(e.start, e.end), e.text)
  const byId = Object.fromEntries(ev.item.criteria.map(c => [c.id, c]))
  assert.equal(byId.result.level, '좋음', '없는 문장 번호지만 전체에서 유일 → 옮겨 찾음')
  assert.equal(byId.clarity.level, '보완 필요')
  assert.deepEqual(byId.clarity.missing, ['문단 요지'])
  assert.equal(byId.questionFit.nextStep, '')
  assert.equal(ev.item.star.action.state, '있음')
  assert.equal(ev.item.star.task.evidence, null)
  assert.equal(ev.meta.model, 'gpt-6-luna')
  assert.equal(ev.meta.sentenceCount, 5)
  assert.equal(ev.meta.quotesRelocated, 1)
  assert.equal(ev.meta.quotesReturned, 6)
  assert.equal(ev.meta.quotesVerified, 6)
  assert.deepEqual(ev.meta.usage, { inputTokens: 1234, outputTokens: 567 })
})

test('지원 동기 문항: 적용되지 않는 기준은 해당 없음, STAR 없음', async () => {
  calls = []
  const { status, body } = await post('MOCK_OK', { question: '지원 동기를 작성해 주세요.' })
  assert.equal(status, 200)
  assert.deepEqual(calls[0].input.applicableCriteria, ['questionFit', 'result', 'jobFit', 'clarity'])
  assert.equal(body.evaluation.item.criteria.find(c => c.id === 'specificity').level, '해당 없음')
  assert.equal(body.evaluation.item.star, null)
})

test('지어낸 인용: 모두 버리고 좋음은 판단 보류로, STAR 있음은 부족으로', async () => {
  const { status, body } = await post('MOCK_FAKEQUOTE')
  assert.equal(status, 200)
  const byId = Object.fromEntries(body.evaluation.item.criteria.map(c => [c.id, c]))
  assert.equal(byId.questionFit.level, '판단 보류')
  assert.equal(byId.result.level, '좋음', '결과 인용은 실제 문장이라 남음')
  assert.equal(body.evaluation.item.star.action.state, '부족')
  assert.ok(body.evaluation.meta.quotesVerified < body.evaluation.meta.quotesReturned)
})

test('형식이 깨진 응답: 한 번 다시 시도해서 성공', async () => {
  calls = []
  const { status } = await post('MOCK_BADJSON_ONCE')
  assert.equal(status, 200)
  assert.equal(calls.length, 2)
})

test('한도 초과(429)는 재시도 없이 429, 다른 오류는 한 번 재시도 후 502', async () => {
  calls = []
  let r = await post('MOCK_429')
  assert.equal(r.status, 429)
  assert.equal(r.body.success, false)
  assert.equal(calls.length, 1)
  calls = []
  r = await post('MOCK_500')
  assert.equal(r.status, 502)
  assert.equal(r.body.message, '근거 평가를 만들지 못했어요. 잠시 후 다시 시도해 주세요.')
  assert.equal(calls.length, 2)
})

test('잘못된 요청은 400, 5,000자를 넘으면 too_long (AI 호출 없음)', async () => {
  calls = []
  const long = '가'.repeat(5001)
  let r = await post('MOCK_OK', { answer: long })
  assert.equal(r.status, 400)
  assert.equal(r.body.code, 'too_long')
  assert.equal(r.body.message, '근거 평가는 5,000자까지 할 수 있어요. (지금 5,001자)')
  r = await post('MOCK_OK', { answer: `  ${'가'.repeat(5000)}   ` })
  assert.equal(r.status, 200, '앞뒤 공백을 빼고 5,000자면 허용')
  r = await post('MOCK_OK', { answer: '짧은 답변' })
  assert.equal(r.status, 400)
  r = await post('', {})
  assert.equal(r.status, 400)
  r = await post('MOCK_OK', { question: '' })
  assert.equal(r.status, 400)
  r = await post('MOCK_OK', { position: 'x'.repeat(101) })
  assert.equal(r.status, 400)
  assert.equal(calls.length, 1, '정상 길이 요청만 AI 호출')
})
