/*
 * 루브릭 평가 결과로 점수와 요약을 계산합니다. (화면 표시용, 네트워크·저장 없음)
 *
 * 총점은 AI가 매기지 않습니다. 기준별 판정에서 아래 공식으로 계산합니다.
 *   기준 충족도 = 판정된 기준 점수의 합 ÷ (판정된 기준 수 × 2) × 100 (반올림)
 *   판단 보류·해당 없음은 분자와 분모에서 모두 뺍니다.
 * 같은 판정이면 항상 같은 점수가 나옵니다.
 *
 * 이 파일은 Node 테스트(front/tests)에서도 그대로 불러 쓰므로 다른 모듈을 import하지 않습니다.
 */

export const LOW_CONFIDENCE_RATIO = 0.3

const FIX_PRIORITY = ['result', 'ownership', 'specificity', 'relevance', 'jobFit']
const STRENGTH_PRIORITY = ['ownership', 'result', 'specificity', 'relevance', 'jobFit']

function pointsOf(rubric, level) {
  const found = rubric.levels.find(item => item.label === level)
  return found && Number.isInteger(found.points) ? found.points : null
}

function maxPoints(rubric) {
  return Math.max(...rubric.levels.map(item => (Number.isInteger(item.points) ? item.points : 0)))
}

function usableItems(items) {
  return (Array.isArray(items) ? items : []).filter(item => item && item.status === 'done' && !item.excluded)
}

// 문항 점수: { points, max, judged, undetermined, notApplicable, ratio }
export function scoreQuestion(item, rubric) {
  const top = maxPoints(rubric)
  let points = 0
  let judged = 0
  let undetermined = 0
  let notApplicable = 0
  for (const criterion of item?.criteria || []) {
    const value = pointsOf(rubric, criterion.level)
    if (value === null) {
      if (criterion.level === '해당 없음') notApplicable++
      else undetermined++
      continue
    }
    points += value
    judged++
  }
  const max = judged * top
  return { points, max, judged, undetermined, notApplicable, ratio: max ? points / max : null }
}

// 전체 기준 충족도: { score(0~100 또는 null), points, max, judged, undetermined, lowConfidence, questions }
export function scoreTotal(items, rubric) {
  let points = 0
  let max = 0
  let judged = 0
  let undetermined = 0
  const list = usableItems(items)
  for (const item of list) {
    const result = scoreQuestion(item, rubric)
    points += result.points
    max += result.max
    judged += result.judged
    undetermined += result.undetermined
  }
  const decidable = judged + undetermined
  return {
    score: max ? Math.round((points / max) * 100) : null,
    points,
    max,
    judged,
    undetermined,
    lowConfidence: decidable > 0 && undetermined / decidable > LOW_CONFIDENCE_RATIO,
    questions: list.length
  }
}

// 기준별 수준 분포: [{ id, name, counts: { 좋음, 보통, '보완 필요', '판단 보류' } }]
export function criteriaDistribution(items, rubric) {
  return rubric.criteria.map(criterion => {
    const counts = { 좋음: 0, 보통: 0, '보완 필요': 0, '판단 보류': 0 }
    for (const item of usableItems(items)) {
      const found = item.criteria?.find(entry => entry.id === criterion.id)
      if (found && found.level in counts) counts[found.level]++
    }
    return { id: criterion.id, name: criterion.name, counts }
  })
}

// 대표 강점과 먼저 보완할 점: 각각 { number, criterionId, criterionName, quote, reason } 또는 null
export function pickHighlights(items, rubric) {
  const list = usableItems(items)
  const nameOf = id => rubric.criteria.find(item => item.id === id)?.name || id
  const build = (item, criterion) => ({
    number: item.number,
    criterionId: criterion.id,
    criterionName: nameOf(criterion.id),
    quote: criterion.evidence?.[0]?.text || '',
    reason: criterion.reason || ''
  })

  let strength = null
  for (const id of STRENGTH_PRIORITY) {
    for (const item of list) {
      const criterion = item.criteria?.find(entry => entry.id === id && entry.level === '좋음' && entry.evidence?.length)
      if (criterion) { strength = build(item, criterion); break }
    }
    if (strength) break
  }

  // 문항 점수가 낮은 순서로, 우선순위 기준의 '보완 필요'를 찾습니다.
  const byScore = [...list].sort((a, b) => {
    const ra = scoreQuestion(a, rubric).ratio ?? 1
    const rb = scoreQuestion(b, rubric).ratio ?? 1
    return ra - rb || a.number - b.number
  })
  let fix = null
  for (const item of byScore) {
    for (const id of FIX_PRIORITY) {
      const criterion = item.criteria?.find(entry => entry.id === id && entry.level === '보완 필요')
      if (criterion) { fix = build(item, criterion); break }
    }
    if (fix) break
  }
  return { strength, fix }
}

// 저장된 근거 위치가 실제 답변과 맞는지 다시 확인합니다. (맞지 않으면 표시하지 않음)
export function evidenceMatches(answer, evidence) {
  return Boolean(
    typeof answer === 'string' &&
    evidence &&
    Number.isInteger(evidence.start) &&
    Number.isInteger(evidence.end) &&
    evidence.start >= 0 &&
    evidence.end > evidence.start &&
    evidence.end <= answer.length &&
    answer.slice(evidence.start, evidence.end) === evidence.text
  )
}

// 답변을 근거 표시용 조각으로 나눕니다: [{ text, evidenceIndex(null 또는 번호) }]
// 서로 겹치는 근거는 앞의 것만 표시합니다.
export function splitByEvidence(answer, evidenceList) {
  const valid = (evidenceList || [])
    .map((evidence, index) => ({ ...evidence, index }))
    .filter(evidence => evidenceMatches(answer, evidence))
    .sort((a, b) => a.start - b.start)
  const parts = []
  let cursor = 0
  for (const evidence of valid) {
    if (evidence.start < cursor) continue
    if (evidence.start > cursor) parts.push({ text: answer.slice(cursor, evidence.start), evidenceIndex: null })
    parts.push({ text: answer.slice(evidence.start, evidence.end), evidenceIndex: evidence.index })
    cursor = evidence.end
  }
  if (cursor < (answer || '').length) parts.push({ text: answer.slice(cursor), evidenceIndex: null })
  return parts
}

// 문항 평가의 모든 기준 근거를 모아, 겹치거나 포함되는 근거를 하나의 표시 구간으로 합칩니다.
// 반환: [{ start, end, text }] (위치 순). 원문과 맞지 않는 근거는 뺍니다.
export function mergeEvidenceRanges(answer, item) {
  const list = []
  for (const criterion of item?.criteria || []) {
    for (const evidence of criterion.evidence || []) {
      if (evidenceMatches(answer, evidence)) list.push({ start: evidence.start, end: evidence.end })
    }
  }
  list.sort((a, b) => a.start - b.start || b.end - a.end)
  const merged = []
  for (const range of list) {
    const last = merged[merged.length - 1]
    if (last && range.start < last.end) last.end = Math.max(last.end, range.end)
    else merged.push({ ...range })
  }
  return merged.map(range => ({ ...range, text: answer.slice(range.start, range.end) }))
}

// 근거가 몇 번째 표시 구간에 들어 있는지 (1부터, 없으면 0)
export function rangeNumber(ranges, evidence) {
  return ranges.findIndex(range => evidence.start >= range.start && evidence.end <= range.end) + 1
}
