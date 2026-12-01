'use strict'

/*
 * 면접 답변 루브릭 평가: 후처리와 근거 인용 검증
 *
 * AI가 돌려준 평가를 그대로 쓰지 않고, 아래 규칙으로 다시 정리합니다.
 * 1. 인용(evidence)은 답변 원문에 실제로 있는 구절만 남깁니다.
 *    (공백·따옴표·앞뒤 문장부호 차이만 허용하고, 비슷한 문장은 인정하지 않습니다)
 * 2. 인용 위치(start, end)는 AI가 아니라 서버가 원문에서 계산합니다.
 * 3. 좋음·보통은 검증된 인용이 있어야 하고, 보완 필요는 인용 또는 빠진 요소(missing)가 있어야 합니다.
 *    조건을 채우지 못한 판정은 '판단 보류'로 바꿉니다.
 * 4. 질문 단계에 맞지 않는 기준은 '해당 없음'으로 채웁니다.
 *
 * 1~3은 자기소개서 평가와 함께 쓰는 rubric/evidenceCore.cjs에 있습니다.
 */

const rubric = require('./interviewRubric.json')
const {
  JUDGED_LEVELS,
  UNDETERMINED,
  NOT_APPLICABLE,
  cleanText,
  normalizeQuote,
  locateQuote,
  verifyCriterion,
  verifyStar,
  notApplicableCriterion
} = require('./evidenceCore.cjs')

// 질문 단계(이름 → 없으면 질문 번호)로 적용 기준을 정합니다.
function stageGroupFor(stage, number) {
  const groups = rubric.stageGroups
  return groups.find(group => group.stages.includes(stage)) ||
    groups.find(group => group.questionNumbers.includes(number)) ||
    null
}

// STAR(상황·과제·행동·결과) 점검은 경험·협업 질문에만 적용합니다. (starApplies)
function applicableCriteria(stage, number) {
  const group = stageGroupFor(stage, number)
  if (!group) return { excluded: false, ids: rubric.criteria.map(item => item.id), starApplies: true, group: null }
  return {
    excluded: Boolean(group.excluded),
    ids: group.excluded ? [] : group.criteria,
    starApplies: Boolean(group.starApplies),
    group
  }
}

/*
 * AI가 돌려준 문항 평가 하나를 검증·정리합니다.
 * input: { number, stage, answer }  raw: AI 출력의 문항 평가
 */
function verifyItem(input, raw) {
  const { excluded, ids, starApplies } = applicableCriteria(input.stage, input.number)
  if (excluded) {
    return { number: input.number, status: 'done', excluded: true, criteria: [], star: null, oneFix: '', rewriteTemplate: '' }
  }
  const rawCriteria = Array.isArray(raw?.criteria) ? raw.criteria : []
  const criteria = rubric.criteria.map(({ id }) => {
    if (!ids.includes(id)) return notApplicableCriterion(id)
    return verifyCriterion(input.answer, id, rawCriteria.find(item => item?.id === id))
  })
  return {
    number: input.number,
    status: 'done',
    excluded: false,
    criteria,
    star: starApplies ? verifyStar(input.answer, raw?.star) : null,
    oneFix: cleanText(raw?.oneFix, 160),
    rewriteTemplate: cleanText(raw?.rewriteTemplate, 240)
  }
}

function failedItem(number, message) {
  return { number, status: 'failed', excluded: false, message: message || '이 문항 평가를 만들지 못했어요.' }
}

module.exports = {
  rubric,
  JUDGED_LEVELS,
  UNDETERMINED,
  NOT_APPLICABLE,
  locateQuote,
  normalizeQuote,
  applicableCriteria,
  verifyItem,
  failedItem
}
