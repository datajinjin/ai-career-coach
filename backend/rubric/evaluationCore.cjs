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
 */

const rubric = require('./interviewRubric.json')

const JUDGED_LEVELS = ['좋음', '보통', '보완 필요']
const UNDETERMINED = '판단 보류'
const NOT_APPLICABLE = '해당 없음'
const STAR_KEYS = ['situation', 'task', 'action', 'result']
const STAR_STATES = ['있음', '부족', '없음']
const MIN_QUOTE = 5
const MAX_QUOTE = 160
const MAX_EVIDENCE = 2

const QUOTE_MAP = {
  '“': '"', '”': '"', '„': '"', '″': '"',
  '‘': "'", '’': "'", '‚': "'", '′': "'"
}
const EDGE_PUNCTUATION = /^[\s.,!?…·:;"'()[\]{}~\-–—]+|[\s.,!?…·:;"'()[\]{}~\-–—]+$/g

function cleanText(value, max) {
  return typeof value === 'string'
    ? value.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, max)
    : ''
}

// 원문을 비교용 문자열로 바꾸면서, 비교용 문자 위치 → 원문 위치 표를 함께 만듭니다.
function buildIndex(answer) {
  let normalized = ''
  const map = []
  let previousSpace = true
  for (let index = 0; index < answer.length; index++) {
    let char = answer[index]
    if (/\s/.test(char)) {
      if (previousSpace) continue
      char = ' '
      previousSpace = true
    } else {
      char = QUOTE_MAP[char] || char
      previousSpace = false
    }
    normalized += char
    map.push(index)
  }
  return { normalized, map }
}

function normalizeQuote(quote) {
  if (typeof quote !== 'string') return ''
  let value = quote.normalize('NFC').replace(/\s+/g, ' ')
  value = [...value].map(char => QUOTE_MAP[char] || char).join('')
  return value.replace(EDGE_PUNCTUATION, '').trim()
}

// 인용을 원문에서 찾아 { text, start, end }로 돌려줍니다. 없으면 null.
function locateQuote(answer, quote) {
  if (typeof answer !== 'string' || !answer) return null
  const target = normalizeQuote(quote)
  if (target.length < MIN_QUOTE || target.length > MAX_QUOTE) return null
  const { normalized, map } = buildIndex(answer)
  const position = normalized.indexOf(target)
  if (position < 0) return null
  const start = map[position]
  const end = map[position + target.length - 1] + 1
  return { text: answer.slice(start, end), start, end }
}

function verifyEvidenceList(answer, list) {
  const verified = []
  for (const item of Array.isArray(list) ? list : []) {
    const quote = typeof item === 'string' ? item : item?.text
    const found = locateQuote(answer, quote)
    if (!found) continue
    if (verified.some(existing => existing.start === found.start && existing.end === found.end)) continue
    verified.push(found)
    if (verified.length >= MAX_EVIDENCE) break
  }
  return verified.sort((a, b) => a.start - b.start)
}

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

function verifyCriterion(answer, id, raw) {
  if (!raw) {
    return { id, level: UNDETERMINED, evidence: [], missing: [], reason: '이 기준의 평가 결과를 받지 못했어요.', nextStep: '' }
  }
  let level = JUDGED_LEVELS.includes(raw.level) ? raw.level : UNDETERMINED
  const evidence = verifyEvidenceList(answer, raw.evidence)
  const missing = (Array.isArray(raw.missing) ? raw.missing : [])
    .map(item => cleanText(item, 20))
    .filter(Boolean)
    .slice(0, 4)
  let reason = cleanText(raw.reason, 120)
  let nextStep = cleanText(raw.nextStep, 120)

  if ((level === '좋음' || level === '보통') && evidence.length === 0) {
    level = UNDETERMINED
    reason = '근거 문장을 답변에서 확인하지 못해 판정을 보류했어요.'
  } else if (level === '보완 필요' && evidence.length === 0 && missing.length === 0) {
    level = UNDETERMINED
    reason = '근거를 확인하지 못해 판정을 보류했어요.'
  }
  if (level === '좋음') nextStep = ''

  return {
    id,
    level,
    evidence,
    missing: level === '보완 필요' ? missing : [],
    reason,
    nextStep
  }
}

function verifyStar(answer, raw) {
  const star = {}
  for (const key of STAR_KEYS) {
    const part = raw?.[key] || {}
    let state = STAR_STATES.includes(part.state) ? part.state : '없음'
    const evidence = state === '없음'
      ? null
      : verifyEvidenceList(answer, part.evidence ? [part.evidence] : [])[0] || null
    if (state === '있음' && !evidence) state = '부족'
    star[key] = { state, evidence: state === '없음' ? null : evidence }
  }
  return star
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
    if (!ids.includes(id)) {
      return { id, level: NOT_APPLICABLE, evidence: [], missing: [], reason: '', nextStep: '' }
    }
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
