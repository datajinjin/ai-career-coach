'use strict'
/*
 * POST /api/interview/evaluate 통합 테스트
 * 실제 OpenAI 대신 가짜 응답 서버를 띄우고(OPENAI_BASE_URL), 서버(server.cjs)를 자식 프로세스로 실행합니다.
 * 회사 이름으로 가짜 서버의 동작을 고릅니다.
 */
const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const path = require('node:path')
const { spawn } = require('node:child_process')

const SERVER_PORT = 3457
const ANSWERS = Array.from({ length: 13 }, (_, i) =>
  `${i + 1}번 답변입니다. 저는 팀 프로젝트에서 데이터 정리를 맡아 입력 양식을 통일했습니다. 그 결과 분석을 다시 진행할 수 있었습니다.`)
const STAGES = ['아이스브레이킹', '지원동기', '지원동기 심화', '개인 경험', '경험 심화 1', '경험 심화 2', '직무 전문성', '전문성 심화 1', '전문성 심화 2', '협업과 소통', '상황 대처', '입사 후 목표', '마지막 질문']
const items = ANSWERS.map((answer, i) => ({ number: i + 1, stage: STAGES[i], question: `${i + 1}번 질문입니다?`, answer }))

let calls = []
let badJsonOnce = true

function rawFor(answer, applicable, mode) {
  const quote = mode === 'fake' ? '지어낸 인용 문장입니다 정말로' : answer.answer.slice(0, 22)
  return {
    number: answer.number,
    criteria: applicable.map(id => id === 'result'
      ? { id, level: '보완 필요', evidence: [], missing: ['수치 근거'], reason: '결과가 막연해요', nextStep: '확인한 변화를 덧붙여 보세요' }
      : { id, level: '좋음', evidence: [quote], missing: [], reason: '좋아요', nextStep: '' }),
    star: {
      situation: { state: '있음', evidence: answer.answer.slice(0, 15) },
      task: { state: '없음', evidence: '' },
      action: { state: '있음', evidence: mode === 'fake' ? '없는 행동 문장입니다' : '입력 양식을 통일했습니다' },
      result: { state: '부족', evidence: '' }
    },
    oneFix: '결과를 확인 가능한 사실로 말해 보세요',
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
        calls.push({ company: input.company, numbers: input.answers.map(a => a.number), model: request.model, maxTokens: request.max_output_tokens })
        const send = (status, obj) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)) }
        if (input.company === 'MOCK_429') return send(429, { error: { message: 'rate limit', type: 'rate_limit' } })
        if (input.company === 'MOCK_BATCH_FAIL' && input.answers.some(a => a.number === 7)) return send(500, { error: { message: 'boom' } })
        let text
        if (input.company === 'MOCK_BADJSON_ONCE' && badJsonOnce) { badJsonOnce = false; text = '{ "items": [ 깨진 JSON' } else {
          const mode = input.company === 'MOCK_FAKEQUOTE' ? 'fake' : 'ok'
          const list = input.answers
            .filter(a => !(input.company === 'MOCK_MISSING' && a.number === 5))
            .map(a => rawFor(a, a.applicableCriteria, mode))
          text = JSON.stringify({ items: list })
        }
        send(200, {
          id: 'resp_mock', object: 'response', status: 'completed', model: request.model,
          output: [{ type: 'message', id: 'msg_mock', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text, annotations: [] }] }],
          usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 }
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
    env: { ...process.env, PORT: String(SERVER_PORT), OPENAI_API_KEY: 'test-key', OPENAI_BASE_URL: `http://127.0.0.1:${mock.address().port}/v1` },
    stdio: 'ignore'
  })
  for (let i = 0; i < 50; i++) {
    try { await fetch(`http://localhost:${SERVER_PORT}/`); return } catch { await new Promise(r => setTimeout(r, 100)) }
  }
  throw new Error('서버가 시작되지 않았어요')
})
test.after(() => { child?.kill(); mock?.close() })

const post = (company, list = items, extra = {}) => fetch(`http://localhost:${SERVER_PORT}/api/interview/evaluate`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ company, position: '데이터 분석', personality: '차분한 분석형', items: list, ...extra })
}).then(async r => ({ status: r.status, body: await r.json() }))

test('정상: 아이스브레이킹 제외, 12문항을 5개씩 3묶음으로 병렬 평가, 인용 위치 검증', async () => {
  calls = []
  const { status, body } = await post('MOCK_OK')
  assert.equal(status, 200)
  const ev = body.evaluation
  assert.equal(ev.version, 1); assert.equal(ev.rubricVersion, 'rubric-2026.11-v1')
  assert.equal(ev.items.length, 13)
  assert.equal(ev.items[0].excluded, true)
  assert.deepEqual(calls.map(c => c.numbers.length).sort(), [2, 5, 5])
  assert.ok(calls.every(c => !c.numbers.includes(1)), '아이스브레이킹은 AI에 보내지 않음')
  assert.ok(calls.every(c => c.model === 'gpt-6-luna' && c.maxTokens === 6000))
  for (const item of ev.items.filter(i => !i.excluded)) {
    assert.equal(item.status, 'done')
    assert.equal(item.criteria.length, 5)
    for (const c of item.criteria) for (const e of c.evidence) assert.equal(items[item.number - 1].answer.slice(e.start, e.end), e.text)
  }
  const q2 = ev.items[1]
  assert.equal(q2.criteria.find(c => c.id === 'ownership').level, '해당 없음')
  assert.equal(q2.star, null)
  assert.equal(ev.items[3].star.situation.state, '있음')
  assert.equal(ev.items[11].star, null, '입사 후 목표는 STAR 점검 없음')
  assert.equal(ev.meta.quotesReturned, ev.meta.quotesVerified)
  assert.equal(body.evaluation.score, undefined, '총점은 응답에 넣지 않음')
})

test('지어낸 인용: 모두 버리고 좋음은 판단 보류로, STAR 있음은 부족으로', async () => {
  const { status, body } = await post('MOCK_FAKEQUOTE')
  assert.equal(status, 200)
  const item = body.evaluation.items[3]
  assert.equal(item.criteria.find(c => c.id === 'relevance').level, '판단 보류')
  assert.equal(item.criteria.find(c => c.id === 'result').level, '보완 필요', '빠진 요소가 있는 보완 필요는 유지')
  assert.equal(item.star.action.state, '부족')
  assert.ok(body.evaluation.meta.quotesReturned > 0)
  assert.ok(body.evaluation.meta.quotesVerified < body.evaluation.meta.quotesReturned)
})

test('형식이 깨진 응답: 그 묶음만 한 번 다시 시도해서 성공', async () => {
  calls = []
  const { status, body } = await post('MOCK_BADJSON_ONCE')
  assert.equal(status, 200)
  assert.equal(calls.length, 4, '3묶음 + 재시도 1회')
  assert.ok(body.evaluation.items.every(i => i.status === 'done'))
})

test('묶음 하나 실패: 그 묶음 문항만 failed, 나머지는 정상(200)', async () => {
  const { status, body } = await post('MOCK_BATCH_FAIL')
  assert.equal(status, 200)
  const failed = body.evaluation.items.filter(i => i.status === 'failed').map(i => i.number)
  assert.deepEqual(failed, [7, 8, 9, 10, 11])
  assert.ok(body.evaluation.items.filter(i => !i.excluded && i.status === 'done').length === 7)
})

test('AI가 문항 하나를 빠뜨림: 그 문항만 failed', async () => {
  const { body } = await post('MOCK_MISSING')
  assert.equal(body.evaluation.items.find(i => i.number === 5).status, 'failed')
  assert.equal(body.evaluation.items.find(i => i.number === 6).status, 'done')
})

test('한도 초과(429): 모든 묶음 실패 → 429와 안내 문구, 재시도하지 않음', async () => {
  calls = []
  const { status, body } = await post('MOCK_429')
  assert.equal(status, 429)
  assert.equal(body.success, false)
  assert.ok(body.message.includes('요청이 많아요'))
  assert.equal(calls.length, 3)
})

test('한 문항만(재도전 평가용)과 아이스브레이킹만 보낸 경우', async () => {
  calls = []
  const one = await post('MOCK_OK', [items[3]])
  assert.equal(one.status, 200); assert.equal(one.body.evaluation.items.length, 1); assert.equal(calls.length, 1)
  calls = []
  const ice = await post('MOCK_OK', [items[0]])
  assert.equal(ice.status, 200); assert.equal(ice.body.evaluation.items[0].excluded, true); assert.equal(calls.length, 0)
})

test('잘못된 요청은 400', async () => {
  assert.equal((await post('MOCK_OK', [])).status, 400)
  assert.equal((await post('MOCK_OK', [items[3], items[3]])).status, 400)
  assert.equal((await post('MOCK_OK', [{ ...items[3], answer: '' }])).status, 400)
  assert.equal((await post('MOCK_OK', [{ ...items[3], answer: 'a'.repeat(2001) }])).status, 400)
  assert.equal((await post('MOCK_OK', items, { personality: '없는 성격' })).status, 400)
  assert.equal((await post('', items)).status, 400)
})
