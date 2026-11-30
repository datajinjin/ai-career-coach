import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// 데모 시나리오와 검사 함수는 다른 모듈을 불러오지 않으므로 소스 그대로 불러옵니다.
const load = async file => import('data:text/javascript,' + encodeURIComponent(readFileSync(new URL(file, import.meta.url), 'utf8')))
const rubric = JSON.parse(readFileSync(new URL('../src/data/interviewRubric.json', import.meta.url), 'utf8'))

test('데모 샘플 시나리오가 서버 응답 형식·화면 검증 규칙·루브릭 평가 규칙을 지킨다', async () => {
  const scenario = (await load('../src/demo/scenarios/dataAnalyst.js')).default
  const { validateScenario } = await load('../src/demo/validateScenario.js')
  assert.deepEqual(validateScenario(scenario, rubric), [])
})

test('데모 샘플: 4번 문항 2회차가 1회차보다 높은 점수 (재도전 장면의 출발점)', async () => {
  const scenario = (await load('../src/demo/scenarios/dataAnalyst.js')).default
  const points = { 좋음: 2, 보통: 1, '보완 필요': 0 }
  const ratio = ev => { const judged = ev.criteria.filter(c => c.level in points); return judged.reduce((s, c) => s + points[c.level], 0) / (judged.length * 2) }
  const [first, second] = scenario.interview.turns[3].attempts
  assert.ok(ratio(second.evaluation) > ratio(first.evaluation))
  assert.equal(scenario.interview.evaluation.spotlightQuestion, 4)
})
