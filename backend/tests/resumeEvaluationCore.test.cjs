'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { classifyQuestion, splitSentences, verifyResumeItem, textHash, rubric } = require('../rubric/resumeEvaluationCore.cjs')

const ANSWER = [
  '저는 데이터로 고객 경험을 개선하는 분석가가 되고 싶어 지원했습니다.',
  '학교 프로젝트에서 설문 응답 1,200건을 정리했습니다. 응답 문항을 다시 설계했습니다!',
  '그 결과 응답률이 12%p 올랐습니다.\n입사 후에는 "고객 이탈" 지표를 먼저 분석하겠습니다.',
  '응답 문항을 다시 설계했습니다.'
].join(' ')

test('문항 유형: 질문 낱말로 분류하고 여러 유형이면 기준을 합친다', () => {
  const motivation = classifyQuestion('지원 동기와 입사 후 이루고 싶은 목표를 작성해 주세요.')
  assert.deepEqual(motivation.ids, ['motivation'])
  assert.deepEqual(motivation.criteria, ['questionFit', 'result', 'jobFit', 'clarity'])
  assert.equal(motivation.starApplies, false)

  const experience = classifyQuestion('팀으로 문제를 해결한 경험과 본인의 역할을 작성해 주세요.')
  assert.deepEqual(experience.ids, ['experience'])
  assert.equal(experience.criteria.length, 5)
  assert.equal(experience.starApplies, true)

  const values = classifyQuestion('본인의 가치관을 소개해 주세요.')
  assert.ok(!values.criteria.includes('jobFit'), '가치관 문항은 직무 연결을 보지 않음')

  const mixed = classifyQuestion('성장 과정에서 겪은 어려움을 극복한 경험을 쓰세요.')
  assert.deepEqual(mixed.ids, ['experience', 'values'])
  assert.equal(mixed.label, '경험·성장 과정·가치관')
  assert.equal(mixed.criteria.length, 5)
  assert.equal(mixed.starApplies, true)

  const general = classifyQuestion('자유롭게 본인을 소개해 주세요.')
  assert.deepEqual(general.ids, ['general'])
  assert.equal(general.criteria.length, 5)
  assert.equal(general.starApplies, false)
})

test('문장 나누기: 문장 끝 부호와 줄바꿈으로 나누고 원문 위치를 보관한다', () => {
  const sentences = splitSentences(ANSWER)
  assert.equal(sentences.length, 6)
  for (const sentence of sentences) assert.equal(ANSWER.slice(sentence.start, sentence.end), sentence.text)
  assert.equal(sentences[1].text, '학교 프로젝트에서 설문 응답 1,200건을 정리했습니다.')
  assert.equal(sentences[2].text, '응답 문항을 다시 설계했습니다!')
  assert.equal(sentences[4].text, '입사 후에는 "고객 이탈" 지표를 먼저 분석하겠습니다.')
  assert.deepEqual(splitSentences('소수점 3.5%는 나누지 않습니다. 끝').map(s => s.text), ['소수점 3.5%는 나누지 않습니다.', '끝'])
  assert.deepEqual(splitSentences('   '), [])
})

const raw = (overrides = {}) => ({
  criteria: [
    { id: 'questionFit', level: '좋음', evidence: [{ sentence: 's1', quote: '분석가가 되고 싶어 지원했습니다' }], missing: [], reason: '첫 문장에 답이 있어요', nextStep: '무시됨' },
    { id: 'specificity', level: '보통', evidence: [{ sentence: 's6', quote: '응답 문항을 다시 설계했습니다' }], missing: [], reason: '과제가 흐려요', nextStep: '과제를 써 보세요' },
    { id: 'result', level: '좋음', evidence: [{ sentence: 's9', quote: '응답률이 12%p 올랐습니다' }], missing: [], reason: '수치가 있어요', nextStep: '' },
    { id: 'jobFit', level: '좋음', evidence: [{ sentence: 's2', quote: '지어낸 인용 문장입니다' }], missing: [], reason: '연결돼요', nextStep: '' },
    { id: 'clarity', level: '보완 필요', evidence: [], missing: [], reason: '근거 없음', nextStep: '' }
  ],
  star: {
    situation: { state: '있음', sentence: 's2', quote: '설문 응답 1,200건을 정리했습니다' },
    task: { state: '있음', sentence: 's2', quote: '없는 과제 문장입니다' },
    action: { state: '있음', sentence: 's3', quote: '응답 문항을 다시 설계했습니다' },
    result: { state: '없음', sentence: '', quote: '' }
  },
  oneFix: '과제를 한 문장으로 써 보세요',
  rewriteTemplate: '저는 [직접 한 일]을 해서 [확인한 변화]를 만들었습니다.',
  ...overrides
})

test('인용 검증: 말한 문장 안에서 찾고, 없으면 전체에서 한 번만 나올 때만 인정한다', () => {
  const question = '팀으로 문제를 해결한 경험과 목표를 쓰세요.'
  const { item, questionType, stats } = verifyResumeItem({ question, answer: ANSWER }, raw())
  assert.deepEqual(questionType.ids, ['motivation', 'experience'])
  const byId = Object.fromEntries(item.criteria.map(c => [c.id, c]))
  for (const c of item.criteria) for (const e of c.evidence) assert.equal(ANSWER.slice(e.start, e.end), e.text)

  // 말한 문장(s1)에서 찾음, 좋음이면 다음 단계는 비움
  assert.equal(byId.questionFit.level, '좋음')
  assert.equal(byId.questionFit.nextStep, '')
  // s6(마지막 문장)에서 찾음: 같은 구절이 s3에도 있지만 말한 문장의 위치를 씀
  const sentences = splitSentences(ANSWER)
  assert.equal(byId.specificity.evidence[0].start, sentences[5].start)
  // 없는 문장 번호(s9) → 전체에서 한 번만 나오므로 옮겨 찾음
  assert.equal(byId.result.level, '좋음')
  assert.equal(byId.result.evidence[0].text, '응답률이 12%p 올랐습니다')
  // 지어낸 인용 → 좋음이 판단 보류로
  assert.equal(byId.jobFit.level, '판단 보류')
  assert.equal(byId.jobFit.evidence.length, 0)
  // 보완 필요인데 인용·빠진 요소 없음 → 판단 보류
  assert.equal(byId.clarity.level, '판단 보류')

  // STAR: 있음인데 인용이 없으면 부족, 없음은 근거 없음
  assert.equal(item.star.situation.state, '있음')
  assert.equal(item.star.task.state, '부족')
  assert.equal(item.star.action.evidence.start, sentences[2].start)
  assert.equal(item.star.result.evidence, null)

  assert.equal(stats.sentenceCount, 6)
  assert.equal(stats.quotesReturned, 7, "기준 인용 4 + STAR 인용 3")
  assert.equal(stats.quotesVerified, 5, "기준 3 + STAR 2")
  assert.equal(stats.quotesRelocated, 1)
})

test('인용 검증: 문장 번호가 틀렸고 같은 구절이 두 번 나오면 버린다', () => {
  const r = raw()
  r.criteria[1].evidence = [{ sentence: 's1', quote: '응답 문항을 다시 설계했습니다' }]
  const { item, stats } = verifyResumeItem({ question: '경험을 쓰세요', answer: ANSWER }, r)
  const specificity = item.criteria.find(c => c.id === 'specificity')
  assert.equal(specificity.level, '판단 보류')
  assert.equal(stats.quotesRelocated, 1, '결과 인용 하나만 옮겨 찾음')
})

test('인용 검증: 문자열 인용도 받고(전체에서 유일할 때), 적용되지 않는 기준은 해당 없음', () => {
  const r = raw()
  r.criteria[0].evidence = ['분석가가 되고 싶어 지원했습니다']
  const { item, questionType } = verifyResumeItem({ question: '지원 동기를 쓰세요', answer: ANSWER }, r)
  assert.deepEqual(questionType.ids, ['motivation'])
  const byId = Object.fromEntries(item.criteria.map(c => [c.id, c]))
  assert.equal(byId.questionFit.level, '좋음')
  assert.equal(byId.specificity.level, '해당 없음')
  assert.equal(item.star, null)
})

test('AI 출력이 비어 있으면 적용 기준은 모두 판단 보류', () => {
  const { item, stats } = verifyResumeItem({ question: '경험을 쓰세요', answer: ANSWER }, null)
  assert.ok(item.criteria.every(c => c.level === '판단 보류'))
  assert.equal(stats.quotesReturned, 0)
  assert.equal(item.star.situation.state, '없음')
})

test('답변 해시: 프런트와 같은 FNV-1a 값', () => {
  assert.equal(textHash(''), '811c9dc5')
  assert.equal(textHash('a'), 'e40c292c')
  assert.equal(textHash('자기소개서'), textHash('자기소개서'))
  assert.notEqual(textHash('자기소개서'), textHash('자기소개서 '))
})

test('루브릭 정의: 기준 5개, 유형의 기준은 모두 정의된 기준, 베타 표기', () => {
  assert.equal(rubric.criteria.length, 5)
  const ids = rubric.criteria.map(c => c.id)
  for (const type of [...rubric.questionTypes, rubric.defaultQuestionType]) {
    assert.ok(type.criteria.every(id => ids.includes(id)), type.id)
  }
  for (const c of rubric.criteria) {
    assert.ok(c.rationale && c.anchors['좋음'] && c.anchors['보통'] && c.anchors['보완 필요'], c.id)
  }
  assert.equal(rubric.status, '베타 기준(외부 검토 전)')
  assert.equal(rubric.inputLimits.maxAnswer, 5000)
})
