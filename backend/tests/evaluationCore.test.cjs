'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { locateQuote, applicableCriteria, verifyItem, rubric } = require('../rubric/evaluationCore.cjs')

const ANSWER = '동아리에서 상권 매출 데이터를 분석할 때 결측치가 많아서 분석이 잘 안 됐던 적이 있습니다.  팀원들과 같이 원인을 찾아보고\n데이터를 정리해서 다시 분석했습니다. 그래서 프로젝트를 "잘" 마무리할 수 있었습니다.'

test('인용: 원문에 그대로 있는 구절은 위치와 함께 찾는다', () => {
  const found = locateQuote(ANSWER, '결측치가 많아서 분석이 잘 안 됐던')
  assert.ok(found)
  assert.equal(ANSWER.slice(found.start, found.end), found.text)
  assert.equal(found.text, '결측치가 많아서 분석이 잘 안 됐던')
})

test('인용: 공백·줄바꿈 차이는 허용하고 원문 구간을 돌려준다', () => {
  const found = locateQuote(ANSWER, '있습니다. 팀원들과 같이 원인을 찾아보고 데이터를 정리해서')
  assert.ok(found)
  assert.equal(ANSWER.slice(found.start, found.end), found.text)
  assert.ok(found.text.includes('\n'))
})

test('인용: 곧은 따옴표와 둥근 따옴표 차이는 허용한다', () => {
  const found = locateQuote(ANSWER, '프로젝트를 “잘” 마무리할')
  assert.ok(found)
  assert.equal(found.text, '프로젝트를 "잘" 마무리할')
})

test('인용: 앞뒤 문장부호는 무시한다', () => {
  assert.ok(locateQuote(ANSWER, '"결측치가 많아서."'))
})

test('인용: 원문에 없는 문장·바꿔 쓴 문장·너무 짧은 인용은 거부한다', () => {
  assert.equal(locateQuote(ANSWER, '결측치를 30% 줄였습니다'), null)
  assert.equal(locateQuote(ANSWER, '결측치가 많아 분석이 어려웠던'), null)
  assert.equal(locateQuote(ANSWER, '분석'), null)
  assert.equal(locateQuote(ANSWER, ''), null)
  assert.equal(locateQuote('', '결측치가 많아서'), null)
})

test('적용 기준: 아이스브레이킹은 평가 제외, 단계 이름이 없으면 질문 번호로 찾는다', () => {
  assert.equal(applicableCriteria('아이스브레이킹', 1).excluded, true)
  assert.deepEqual(applicableCriteria('지원동기', 2).ids, ['relevance', 'result', 'jobFit'])
  assert.deepEqual(applicableCriteria('', 13).ids, ['relevance', 'jobFit'])
  assert.equal(applicableCriteria('알 수 없음', 99).ids.length, rubric.criteria.length)
})

const raw = {
  criteria: [
    { id: 'relevance', level: '좋음', evidence: ['결측치가 많아서 분석이 잘 안 됐던'], missing: [], reason: '질문한 문제를 바로 말했어요', nextStep: '없음' },
    { id: 'specificity', level: '보통', evidence: ['존재하지 않는 문장입니다'], missing: [], reason: 'r', nextStep: 'n' },
    { id: 'ownership', level: '보완 필요', evidence: [], missing: ['본인 행동'], reason: 'r', nextStep: 'n' },
    { id: 'result', level: '보완 필요', evidence: [], missing: [], reason: 'r', nextStep: 'n' },
    { id: 'jobFit', level: '해당 없음', evidence: [], missing: [], reason: 'r', nextStep: 'n' }
  ],
  star: {
    situation: { state: '있음', evidence: '상권 매출 데이터를 분석할 때' },
    task: { state: '있음', evidence: '지어낸 과제 문장입니다' },
    action: { state: '부족', evidence: '원인을 찾아보고' },
    result: { state: '없음', evidence: null }
  },
  oneFix: '내가 한 일을 먼저 말해 보세요',
  rewriteTemplate: '저는 [직접 한 일]을 해서 [확인한 변화]를 만들었습니다.'
}

test('문항 검증: 판정 보정 규칙', () => {
  const item = verifyItem({ number: 4, stage: '개인 경험', answer: ANSWER }, raw)
  const by = id => item.criteria.find(c => c.id === id)
  assert.equal(item.excluded, false)
  assert.equal(item.criteria.length, rubric.criteria.length)
  assert.equal(by('relevance').level, '좋음')
  assert.equal(by('relevance').nextStep, '', '좋음이면 다음 단계는 비운다')
  assert.equal(by('specificity').level, '판단 보류', '인용이 원문에 없으면 판단 보류')
  assert.equal(by('ownership').level, '보완 필요', '빠진 요소가 있으면 보완 필요 유지')
  assert.deepEqual(by('ownership').missing, ['본인 행동'])
  assert.equal(by('result').level, '판단 보류', '보완 필요인데 인용도 빠진 요소도 없으면 판단 보류')
  assert.equal(by('jobFit').level, '판단 보류', '적용 기준에 AI가 해당 없음을 주면 판단 보류')
  assert.equal(item.star.situation.state, '있음')
  assert.equal(item.star.task.state, '부족', '있음인데 인용 검증 실패 → 부족')
  assert.equal(item.star.action.evidence.text, '원인을 찾아보고')
  assert.equal(item.star.result.evidence, null)
  for (const c of item.criteria) for (const e of c.evidence) assert.equal(ANSWER.slice(e.start, e.end), e.text)
})

test('문항 검증: 적용되지 않는 기준은 해당 없음, 아이스브레이킹은 제외', () => {
  const item = verifyItem({ number: 2, stage: '지원동기', answer: ANSWER }, raw)
  assert.equal(item.criteria.find(c => c.id === 'ownership').level, '해당 없음')
  assert.equal(item.star, null)
  assert.equal(verifyItem({ number: 12, stage: '입사 후 목표', answer: ANSWER }, raw).star, null, '목표 질문은 STAR 점검 없음')
  assert.notEqual(verifyItem({ number: 10, stage: '협업과 소통', answer: ANSWER }, raw).star, null)
  const ice = verifyItem({ number: 1, stage: '아이스브레이킹', answer: ANSWER }, raw)
  assert.equal(ice.excluded, true)
  assert.equal(ice.criteria.length, 0)
})

test('문항 검증: AI 출력이 비어 있으면 적용 기준은 모두 판단 보류', () => {
  const item = verifyItem({ number: 7, stage: '직무 전문성', answer: ANSWER }, null)
  const applied = item.criteria.filter(c => c.level !== '해당 없음')
  assert.equal(applied.length, 3)
  assert.ok(applied.every(c => c.level === '판단 보류'))
})
