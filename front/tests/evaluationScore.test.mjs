import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { scoreQuestion, scoreTotal, criteriaDistribution, pickHighlights, evidenceMatches, splitByEvidence } from '../src/services/evaluationScore.mjs'

const rubric = JSON.parse(readFileSync(new URL('../src/data/interviewRubric.json', import.meta.url), 'utf8'))
const c = (id, level, evidence = []) => ({ id, level, evidence, missing: [], reason: id + ' 이유', nextStep: '' })
const items = [
  { number: 1, status: 'done', excluded: true, criteria: [] },
  { number: 4, status: 'done', excluded: false, criteria: [c('relevance', '좋음', [{ text: 'A', start: 0, end: 1 }]), c('specificity', '보완 필요'), c('ownership', '보완 필요'), c('result', '보완 필요'), c('jobFit', '보통')] },
  { number: 5, status: 'done', excluded: false, criteria: [c('relevance', '좋음'), c('specificity', '좋음'), c('ownership', '좋음', [{ text: '저는', start: 0, end: 2 }]), c('result', '판단 보류'), c('jobFit', '해당 없음')] },
  { number: 6, status: 'failed', excluded: false }
]

test('문항 점수: 판단 보류·해당 없음은 분자·분모에서 제외', () => {
  assert.deepEqual(scoreQuestion(items[1], rubric), { points: 3, max: 10, judged: 5, undetermined: 0, notApplicable: 0, ratio: 0.3 })
  const q5 = scoreQuestion(items[2], rubric)
  assert.equal(q5.points, 6); assert.equal(q5.max, 6); assert.equal(q5.undetermined, 1); assert.equal(q5.notApplicable, 1)
})

test('기준 충족도: 공식대로 계산하고 실패·제외 문항은 빼며 같은 입력이면 같은 값', () => {
  const total = scoreTotal(items, rubric)
  assert.equal(total.points, 9); assert.equal(total.max, 16)
  assert.equal(total.score, Math.round(9 / 16 * 100))
  assert.equal(total.questions, 2)
  assert.equal(total.lowConfidence, false)
  assert.deepEqual(scoreTotal(items, rubric), total)
})

test('기준 충족도: 판단 보류가 30%를 넘으면 신뢰도 낮음, 판정이 없으면 null', () => {
  const many = [{ number: 4, status: 'done', excluded: false, criteria: [c('relevance', '좋음'), c('specificity', '판단 보류'), c('ownership', '판단 보류')] }]
  assert.equal(scoreTotal(many, rubric).lowConfidence, true)
  assert.equal(scoreTotal([], rubric).score, null)
})

test('분포와 대표 강점·먼저 보완할 점', () => {
  const dist = criteriaDistribution(items, rubric)
  assert.equal(dist.find(d => d.id === 'relevance').counts['좋음'], 2)
  const { strength, fix } = pickHighlights(items, rubric)
  assert.equal(strength.number, 5); assert.equal(strength.criterionId, 'ownership'); assert.equal(strength.quote, '저는')
  assert.equal(fix.number, 4); assert.equal(fix.criterionId, 'result')
})

test('근거 위치 재확인과 답변 나누기', () => {
  const answer = '저는 결측치를 정리했습니다.'
  assert.equal(evidenceMatches(answer, { text: '결측치를', start: 3, end: 7 }), true)
  assert.equal(evidenceMatches(answer, { text: '결측치를', start: 4, end: 8 }), false)
  assert.equal(evidenceMatches(answer, { text: 'x', start: 0, end: 99 }), false)
  const parts = splitByEvidence(answer, [{ text: '결측치를', start: 3, end: 7 }, { text: '틀린 위치', start: 0, end: 5 }])
  assert.deepEqual(parts.map(p => p.evidenceIndex), [null, 0, null])
  assert.equal(parts.map(p => p.text).join(''), answer)
})
