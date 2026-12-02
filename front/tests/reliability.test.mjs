import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { metricRows, measurementFacts, limitations, agreementRows, formatPercent, CONSISTENCY_NOTE, GOAL_NOTE } from '../src/services/reliabilityView.mjs'

// 형식 확인용 데이터 (실제 측정 결과가 아님)
const sample = (extra = {}) => ({
  schemaVersion: 1, target: 'resume', runId: 'resume-x', createdAt: '2026-12-01T00:00:00.000Z', date: '2026-12-01', model: 'test-model', modelSource: 'response',
  rubricVersion: 'resume-rubric-2026.12-v1', golden: { version: 1, status: '초안 — 사람 검토 전', sets: 6, answers: 18 }, runs: 5,
  evaluations: { planned: 90, succeeded: 90, failed: 0 },
  metrics: { orderAccuracy: 0.5, extremeOrderAccuracy: 0.25, repeatAgreement: 0.75, undeterminedRate: 0.1, quoteVerifiedRate: 0.9, quoteRelocatedRate: 0.02 },
  counts: { orderPairs: 90, agreementKeys: 84, decidableCriteria: 420, undetermined: 42, quotesReturned: 200, quotesVerified: 180, quotesRelocated: 4 },
  targets: { orderAccuracy: 0.9, repeatAgreement: 0.8, undeterminedRateMax: 0.2 }, agreement: null,
  rubricCurrentVersion: 'resume-rubric-2026.12-v1', rubricMatches: true, droppedQuotes: 20,
  targetsMet: { orderAccuracy: false, repeatAgreement: false, undeterminedRate: true },
  ...extra
})

test('지표 표: 모든 비율에 분모, 버린 인용 수, 사전 목표 충족/미달 글자', () => {
  const rows = metricRows(sample())
  assert.deepEqual(rows.map(r => r.id), ['orderAccuracy', 'repeatAgreement', 'undeterminedRate', 'quoteVerifiedRate', 'quoteRelocatedRate'])
  const by = Object.fromEntries(rows.map(r => [r.id, r]))
  assert.equal(by.orderAccuracy.value, '50.0%'); assert.equal(by.orderAccuracy.detail, '90쌍 중 45쌍')
  assert.ok(by.orderAccuracy.description.includes('25.0%'))
  assert.equal(by.repeatAgreement.detail, '답변·기준 84개, 각 5회')
  assert.equal(by.undeterminedRate.detail, '420개 판정 중 42개')
  assert.equal(by.quoteVerifiedRate.detail, 'AI 인용 200개 중 180개 · 서버가 버린 인용 20개')
  assert.equal(by.orderAccuracy.goal.text, '90% 이상 · 미달')
  assert.equal(by.undeterminedRate.goal.text, '20% 이하 · 충족')
  assert.equal(by.quoteVerifiedRate.goal.text, '—')
  const interviewRows = metricRows(sample({ metrics: { ...sample().metrics, quoteRelocatedRate: null }, counts: { ...sample().counts, quotesRelocated: null } }))
  assert.equal(interviewRows.length, 5)
  assert.equal(interviewRows[4].value, '해당 없음', '면접 재배치 비율(null)은 해당 없음')
  assert.equal(interviewRows[4].detail, '면접 평가는 문장 번호로 인용을 찾지 않아요')
  assert.deepEqual(metricRows(null), [])
  assert.equal(formatPercent(0.936), '93.6%'); assert.equal(formatPercent(1), '100.0%'); assert.equal(formatPercent(null), '측정 안 됨')
})

test('측정 정보·한계: 측정일·모델·기준 답변 수, AI 기준 답변 일관성(사람 일치도 아님)·쉬운 시험·±1 제안값', () => {
  const facts = Object.fromEntries(measurementFacts(sample()).map(f => [f.label, f.value]))
  assert.equal(facts['측정일'], '2026-12-01')
  assert.equal(facts['기준 답변'], '18개 (6세트 × 3수준) × 5회 = 평가 90회 (성공 90회)')
  assert.equal(facts['평균 토큰'], '해당 없음 (면접 평가 API는 토큰 수를 돌려주지 않아요)', '토큰 null은 해당 없음')
  assert.equal(Object.fromEntries(measurementFacts(sample({ tokens: { evaluations: 90, avgInput: 1949, avgOutput: 890 } })).map(f => [f.label, f.value]))['평균 토큰'], '입력 1,949 · 출력 890 (평가 90회 평균)')
  assert.equal(Object.fromEntries(measurementFacts(sample({ modelSource: 'server-env-default' })).map(f => [f.label, f.value]))['모델'], 'test-model (측정 스크립트 환경 설정 기준)')
  const list = limitations(sample(), 'resume').join('\n')
  assert.ok(list.includes(CONSISTENCY_NOTE) && list.includes('사람 평가와의 일치도가 아니에요'))
  assert.ok(list.includes('쉬운 시험일 수 있어요'))
  assert.ok(list.includes('±1점') && list.includes('제안값'))
  assert.ok(list.includes(GOAL_NOTE) && list.includes('18개 × 5회'))
  assert.ok(limitations(sample({ modelSource: 'server-env-default' }), 'interview').some(t => t.includes('모델 이름을 돌려주지 않아서')))
  assert.ok(limitations(null, 'interview').length >= 6, '측정이 없어도 한계는 보여 줌')
})

test('사람 평가 일치도 행: 데이터가 있을 때만', () => {
  assert.deepEqual(agreementRows(sample()), [])
  const rows = agreementRows(sample({ agreement: { createdAt: '2026-12-02T00:00:00Z', raters: 2, aiVsRater: [{ raterId: 'R1', pairs: 80, excluded: 4, agreement: 0.5, weightedKappa: null }], raterVsRater: [{ raters: ['R1', 'R2'], pairs: 84, excluded: 0, agreement: 0.25, weightedKappa: 0.123 }] } }))
  assert.deepEqual(rows.map(r => [r.label, r.agreement, r.kappa]), [['AI ↔ R1', '50.0%', '계산 불가'], ['R1 ↔ R2', '25.0%', '0.12']])
})

test('화면용 데이터 파일 형식', () => {
  const data = JSON.parse(readFileSync(new URL('../src/data/evaluationReliability.json', import.meta.url), 'utf8'))
  assert.equal(data.schemaVersion, 1)
  assert.deepEqual(Object.keys(data.targets).sort(), ['interview', 'jobPosting', 'resume'])
})

// 과장하지 않는 문구: 정확도가 검증된 것처럼 쓰지 않기, 자격·권위 표현 금지
const BANNED = ['전문가', '공인', '인증', '검증된', '검증했', '입증', '신뢰할 수 있', '믿을 만', '객관적', '과학적', '정확한 평가', '평가 정확도', '보장', '합격 수준', '✓', '업계 표준이에요', '사람과 같은', '채용 담당자']
test('신뢰성 화면 문구에 과장·자격·권위 표현이 없다', () => {
  for (const file of ['../src/components/evaluation/EvaluationReliabilityPanel.vue', '../src/services/reliabilityView.mjs', '../src/data/evaluationReliability.json']) {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8')
    for (const word of BANNED) assert.ok(!text.includes(word), `${file}에 "${word}"`)
  }
})
