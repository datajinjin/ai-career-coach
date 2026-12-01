'use strict'

/*
 * 근거 인용 검증 공통 로직 (면접 평가·자기소개서 평가가 함께 씁니다)
 *
 * 1. 인용은 원문에 실제로 있는 구절만 남깁니다.
 *    (공백·따옴표·앞뒤 문장부호 차이만 허용하고, 비슷한 문장은 인정하지 않습니다)
 * 2. 인용 위치(start, end)는 AI가 아니라 서버가 원문에서 계산합니다.
 * 3. 좋음·보통은 검증된 인용이 있어야 하고, 보완 필요는 인용 또는 빠진 요소(missing)가 있어야 합니다.
 *    조건을 채우지 못한 판정은 '판단 보류'로 바꿉니다.
 *
 * 인용을 찾는 방법(locate)은 바꿔 끼울 수 있습니다. 기본값은 원문 전체에서 처음 나오는 위치입니다.
 * (자기소개서는 문장 번호를 함께 받아 그 문장 안에서 찾습니다: rubric/resumeEvaluationCore.cjs)
 */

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

function validTarget(quote) {
  const target = normalizeQuote(quote)
  return target.length >= MIN_QUOTE && target.length <= MAX_QUOTE ? target : ''
}

function toRange(answer, map, position, length) {
  const start = map[position]
  const end = map[position + length - 1] + 1
  return { text: answer.slice(start, end), start, end }
}

// 인용을 원문에서 찾아 { text, start, end }로 돌려줍니다. 없으면 null. (처음 나오는 위치)
function locateQuote(answer, quote) {
  if (typeof answer !== 'string' || !answer) return null
  const target = validTarget(quote)
  if (!target) return null
  const { normalized, map } = buildIndex(answer)
  const position = normalized.indexOf(target)
  if (position < 0) return null
  return toRange(answer, map, position, target.length)
}

// 원문 전체에서 딱 한 번 나올 때만 위치를 돌려줍니다. (두 번 이상이면 어느 쪽인지 모르므로 null)
function locateUniqueQuote(answer, quote) {
  if (typeof answer !== 'string' || !answer) return null
  const target = validTarget(quote)
  if (!target) return null
  const { normalized, map } = buildIndex(answer)
  const position = normalized.indexOf(target)
  if (position < 0 || normalized.indexOf(target, position + 1) >= 0) return null
  return toRange(answer, map, position, target.length)
}

const defaultLocate = (answer, item) => locateQuote(answer, typeof item === 'string' ? item : item?.text)

// 인용 목록을 검증해 원문 구간 목록으로 돌려줍니다. (중복 제거, 최대 MAX_EVIDENCE개, 위치 순)
function verifyEvidenceList(answer, list, locate = defaultLocate) {
  const verified = []
  for (const item of Array.isArray(list) ? list : []) {
    const found = locate(answer, item)
    if (!found) continue
    if (verified.some(existing => existing.start === found.start && existing.end === found.end)) continue
    verified.push({ text: found.text, start: found.start, end: found.end })
    if (verified.length >= MAX_EVIDENCE) break
  }
  return verified.sort((a, b) => a.start - b.start)
}

function undeterminedCriterion(id) {
  return { id, level: UNDETERMINED, evidence: [], missing: [], reason: '이 기준의 평가 결과를 받지 못했어요.', nextStep: '' }
}

function notApplicableCriterion(id) {
  return { id, level: NOT_APPLICABLE, evidence: [], missing: [], reason: '', nextStep: '' }
}

function verifyCriterion(answer, id, raw, locate = defaultLocate) {
  if (!raw) return undeterminedCriterion(id)
  let level = JUDGED_LEVELS.includes(raw.level) ? raw.level : UNDETERMINED
  const evidence = verifyEvidenceList(answer, raw.evidence, locate)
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

// STAR 점검: part.evidence(문자열) 또는 locate가 이해하는 형식을 받습니다.
function verifyStar(answer, raw, locate = defaultLocate, pickEvidence = part => (part.evidence ? [part.evidence] : [])) {
  const star = {}
  for (const key of STAR_KEYS) {
    const part = raw?.[key] || {}
    let state = STAR_STATES.includes(part.state) ? part.state : '없음'
    const evidence = state === '없음'
      ? null
      : verifyEvidenceList(answer, pickEvidence(part), locate)[0] || null
    if (state === '있음' && !evidence) state = '부족'
    star[key] = { state, evidence: state === '없음' ? null : evidence }
  }
  return star
}

module.exports = {
  JUDGED_LEVELS,
  UNDETERMINED,
  NOT_APPLICABLE,
  STAR_KEYS,
  STAR_STATES,
  MIN_QUOTE,
  MAX_QUOTE,
  MAX_EVIDENCE,
  cleanText,
  buildIndex,
  normalizeQuote,
  locateQuote,
  locateUniqueQuote,
  verifyEvidenceList,
  verifyCriterion,
  verifyStar,
  undeterminedCriterion,
  notApplicableCriterion
}
