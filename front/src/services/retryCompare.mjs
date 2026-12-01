/*
 * 재도전 비교: 1회차와 2회차(이후 회차) 평가를 비교합니다. (화면 표시용, 네트워크·저장 없음)
 *
 * 과장하지 않기 위한 규칙
 * - 문항 점수 차이가 ±1점 이하이면 "변화 작음"으로 봅니다.
 *   (±1은 같은 답변도 판정이 조금 달라질 수 있다는 점을 고려한 이 프로젝트의 제안값이며,
 *    통계적으로 계산한 오차 범위가 아닙니다.)
 * - 기준별로는 수준이 오르고 2회차에 그 기준의 근거 문장이 있을 때만 "올라감"으로 봅니다.
 *   근거 없이 수준만 오른 경우는 "같음(판정만 달라짐)"으로 표시합니다.
 * - 어느 쪽이든 판단 보류면 그 기준은 "비교할 수 없음", 판정된 기준 수가 다르면 점수 비교를 제한합니다.
 *
 * 이 파일은 Node 테스트(front/tests)에서도 불러 쓰므로 다른 모듈을 import하지 않습니다.
 */

export const SMALL_CHANGE_POINTS = 1

const RANK = { 좋음: 2, 보통: 1, '보완 필요': 0 }
const FOCUS_PRIORITY = ['result', 'ownership', 'specificity', 'relevance', 'jobFit']
const STAR_KEYS = ['situation', 'task', 'action', 'result']

function questionPoints(item) {
  let points = 0
  let judged = 0
  for (const criterion of item?.criteria || []) {
    if (criterion.level in RANK) {
      points += RANK[criterion.level]
      judged++
    }
  }
  return { points, max: judged * 2, judged }
}

function criterionChange(before, after) {
  const from = before?.level || '판단 보류'
  const to = after?.level || '판단 보류'
  if (from === '해당 없음' || to === '해당 없음') return { change: 'na', levelOnly: false }
  if (!(from in RANK) || !(to in RANK)) return { change: 'unknown', levelOnly: false }
  if (RANK[to] > RANK[from]) {
    return (after.evidence || []).length > 0
      ? { change: 'up', levelOnly: false }
      : { change: 'same', levelOnly: true }
  }
  if (RANK[to] < RANK[from]) return { change: 'down', levelOnly: false }
  return { change: 'same', levelOnly: false }
}

export const CHANGE_LABEL = {
  up: { symbol: '▲', text: '올라감' },
  same: { symbol: '=', text: '같음' },
  down: { symbol: '▼', text: '내려감' },
  unknown: { symbol: '?', text: '비교할 수 없음' },
  na: { symbol: '–', text: '해당 없음' }
}

// 2회차에서 다음에 집중할 기준 하나 (보완 필요 → 보통 순, 우선순위 순)
export function nextFocus(item, rubric) {
  const nameOf = id => rubric.criteria.find(entry => entry.id === id)?.name || id
  for (const level of ['보완 필요', '보통']) {
    for (const id of FOCUS_PRIORITY) {
      const found = item?.criteria?.find(entry => entry.id === id && entry.level === level)
      if (found) return { id, name: nameOf(id), level, nextStep: found.nextStep || '', missing: found.missing || [] }
    }
  }
  return null
}

/*
 * 결과: {
 *   first, second: { points, max, judged },
 *   delta, kind: 'improved' | 'small' | 'notImproved' | 'limited',
 *   criteria: [{ id, name, from, to, change, levelOnly, evidence }],
 *   upCount, downCount, star: [{ key, from, to }] | null, focus, summary
 * }
 */
export function compareAttempts(firstItem, secondItem, rubric) {
  const first = questionPoints(firstItem)
  const second = questionPoints(secondItem)
  const delta = second.points - first.points

  const criteria = rubric.criteria.map(({ id, name }) => {
    const before = firstItem?.criteria?.find(entry => entry.id === id)
    const after = secondItem?.criteria?.find(entry => entry.id === id)
    const { change, levelOnly } = criterionChange(before, after)
    return {
      id,
      name,
      from: before?.level || '판단 보류',
      to: after?.level || '판단 보류',
      change,
      levelOnly,
      reason: after?.reason || '',
      evidence: change === 'up' ? (after.evidence || []) : []
    }
  })
  const upCount = criteria.filter(entry => entry.change === 'up').length
  const downCount = criteria.filter(entry => entry.change === 'down').length

  let kind
  if (first.judged !== second.judged || first.judged === 0) kind = 'limited'
  else if (Math.abs(delta) <= SMALL_CHANGE_POINTS && delta !== 0) kind = 'small'
  else if (delta > SMALL_CHANGE_POINTS) kind = 'improved'
  else kind = 'notImproved'

  const star = firstItem?.star && secondItem?.star
    ? STAR_KEYS.map(key => ({ key, from: firstItem.star[key]?.state || '없음', to: secondItem.star[key]?.state || '없음' }))
    : null

  return { first, second, delta, kind, criteria, upCount, downCount, star, focus: nextFocus(secondItem, rubric), summary: summaryText(kind, delta, criteria) }
}

function summaryText(kind, delta, criteria) {
  const up = criteria.filter(entry => entry.change === 'up')
  if (kind === 'limited') {
    return '판단 보류된 기준이 있어 점수를 그대로 비교하기 어려워요. 기준별 변화를 확인해 주세요.'
  }
  if (kind === 'small') {
    return `점수 차이가 작아요(${delta > 0 ? '+' : ''}${delta}점). 같은 답변도 평가가 조금 달라질 수 있어서, 이 정도는 실력 변화로 보기 어려워요.`
  }
  if (kind === 'improved') {
    const named = up.slice(0, 2).map(entry => `${entry.name} ${entry.from} → ${entry.to}`).join(', ')
    return `+${delta}점 올랐어요.${named ? ` 특히 달라진 기준: ${named}.` : ''}`
  }
  return '이번에는 점수가 오르지 않았어요. 한 번에 하나만 고치는 게 효과적이에요. 아래 \'아직 보완할 점\' 하나만 골라 다시 시도해 보세요.'
}

// 1회차(이전) 답변과 거의 같은지: 공백·문장부호만 다른 경우
export function isNearDuplicate(a, b) {
  const normalize = value => (typeof value === 'string' ? value : '')
    .normalize('NFC')
    .replace(/[\s.,!?…·:;"'“”‘’()[\]{}~\-–—]/g, '')
  const left = normalize(a)
  return left.length > 0 && left === normalize(b)
}

// 리포트 카드용 짧은 표시: "+6점", "+1점(변화 작음)", "비교 제한"
export function deltaLabel(comparison) {
  if (comparison.kind === 'limited') return '점수 비교 제한'
  const sign = comparison.delta > 0 ? '+' : ''
  if (comparison.kind === 'small') return `${sign}${comparison.delta}점(변화 작음)`
  return `${sign}${comparison.delta}점`
}
