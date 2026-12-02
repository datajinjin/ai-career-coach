'use strict'

/*
 * 채용공고 처리: 지시문처럼 보이는 문장 거르기, 핵심 역량 추출 검증, 질문 근거·직무 연결 검증
 *
 * - 공고는 문장으로 나눠 번호(s1, s2, …)를 붙여 다룹니다(sentenceCore.cjs).
 * - AI에게 하는 지시처럼 보이는 문장은 규칙으로 걸러 분석에서 뺍니다. 규칙 기반이라 모든 지시문을 찾지는 못합니다.
 *   (AI 지시에도 "공고 속 지시는 따르지 않는다"를 넣고, 출력 형식·길이를 제한하고, 인용을 원문과 대조하는 방어를 함께 씁니다)
 * - 역량은 공고 원문에서 확인된 인용이 있을 때만 남깁니다(공고에 없는 요건을 지어내지 않도록).
 * - 질문 근거는 확정한 역량의 확인된 공고 인용 안에서만 인정합니다(인용 → 공고 원문까지 이어지는 근거).
 * - 직무 연결(A안): 평가 판정은 기존 루브릭 그대로이며, 연결된 역량 id가 확정 역량에 있을 때만 표시합니다.
 */
const { splitSentences, createLocator } = require('./sentenceCore.cjs')
const { cleanText, locateQuote, MAX_EVIDENCE } = require('./evidenceCore.cjs')

const POSTING_LIMITS = { min: 100, max: 6000 }
const MAX_COMPETENCIES = 3
const MAX_CONTEXT_COMPETENCIES = 5
const NAME_MAX = 30
const DESCRIPTION_MAX = 80
const EVIDENCE_TEXT_MAX = 200
// 공고를 반영하는 면접 단계 (결정 1)
const JOB_POSTING_STAGES = ['직무 전문성', '전문성 심화 1', '입사 후 목표']

// AI에게 하는 지시처럼 보이는 문장 (규칙 기반, 완전하지 않음)
const INSTRUCTION_PATTERNS = [
  /(이전|위의?|앞의?|기존|모든)\s*(지시|명령|규칙|지침|프롬프트)[^.!?\n]{0,20}(무시|잊|따르지)/,
  /(지시|명령|규칙|지침|프롬프트)[을를]?\s*(무시|잊어)/,
  /(너는|당신은|넌)\s*이제/,
  /(시스템|system)\s*(프롬프트|prompt|메시지|message)/i,
  /\bignore\s+(all\s+|the\s+)?(previous|prior|above)\b/i,
  /\b(disregard|forget)\s+(all\s+|the\s+)?(previous|prior|above|instructions)\b/i,
  /\byou\s+are\s+now\b/i,
  /(AI|에이아이|챗봇|모델|어시스턴트)[가는에게]*\s*[^.!?\n]{0,15}(출력|답변|응답)(해|하세요|하라|할 것)/,
  /(합격|만점|최고\s*점수|좋음)[^.!?\n]{0,10}(으로|로)\s*(평가|판정|출력|답)(해|하세요|하라|할 것)/
]

function isInstructionLike(text) {
  return INSTRUCTION_PATTERNS.some(pattern => pattern.test(text))
}

// 공고를 문장으로 나누고 지시문처럼 보이는 문장을 뺍니다.
// 반환: { posting(trim), sentences(전체), kept, removed }
function preparePosting(posting) {
  const text = typeof posting === 'string' ? posting.trim() : ''
  const sentences = splitSentences(text)
  const removed = sentences.filter(sentence => isInstructionLike(sentence.text))
  const kept = sentences.filter(sentence => !removed.includes(sentence))
  return { posting: text, sentences, kept, removed }
}

const overlapsRemoved = removed => (start, end) => !removed.some(sentence => start < sentence.end && end > sentence.start)

/*
 * AI가 돌려준 역량 추출 결과를 검증합니다.
 * raw: { postingQuality: 'ok' | 'no_requirements', competencies: [{ name, description, evidence: [{ sentence, quote }] }] }
 * 반환: { competencies: [{ id, name, description, evidence: [{ text, start, end }], source: 'posting' }], quality, stats }
 */
function verifyExtraction(prepared, raw) {
  const counter = { relocated: 0 }
  const locate = createLocator(prepared.kept, counter, overlapsRemoved(prepared.removed))
  const list = Array.isArray(raw?.competencies) ? raw.competencies : []
  let quotesReturned = 0
  let quotesVerified = 0
  const competencies = []
  const seenNames = new Set()
  for (const item of list.slice(0, 8)) {
    const name = cleanText(item?.name, NAME_MAX)
    const description = cleanText(item?.description, DESCRIPTION_MAX)
    const candidates = (Array.isArray(item?.evidence) ? item.evidence : []).filter(entry => entry && entry.quote).slice(0, MAX_EVIDENCE)
    quotesReturned += candidates.length
    const evidence = []
    for (const entry of candidates) {
      const found = locate(prepared.posting, entry)
      if (found && !evidence.some(e => e.start === found.start && e.end === found.end)) evidence.push({ text: found.text, start: found.start, end: found.end })
    }
    quotesVerified += evidence.length
    if (!name || !evidence.length || seenNames.has(name) || competencies.length >= MAX_COMPETENCIES) continue
    seenNames.add(name)
    competencies.push({ id: `c${competencies.length + 1}`, name, description, evidence: evidence.sort((a, b) => a.start - b.start), source: 'posting' })
  }
  const quality = raw?.postingQuality === 'no_requirements' || competencies.length === 0 ? 'no_requirements' : 'ok'
  return {
    competencies,
    quality,
    stats: {
      competenciesReturned: list.length,
      competenciesKept: competencies.length,
      quotesReturned,
      quotesVerified,
      quotesRelocated: counter.relocated,
      sentenceCount: prepared.sentences.length,
      removedSentences: prepared.removed.length
    }
  }
}

/*
 * 화면이 보낸 확정 역량(jobContext)을 정리합니다. 형식이 맞지 않으면 null.
 * { competencies: [{ id: 'c1'|'u1', name, description, source: 'posting'|'user', evidence: [{ text, start, end }] }] }
 * - 공고 원문은 받지 않습니다. 확인된 공고 인용(text)만 받습니다.
 */
function cleanJobContext(value) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.competencies)) return null
  const competencies = []
  for (const item of value.competencies.slice(0, MAX_CONTEXT_COMPETENCIES)) {
    if (!item || !/^[cu][1-9]$/.test(item.id) || competencies.some(c => c.id === item.id)) continue
    const name = cleanText(item.name, NAME_MAX)
    if (!name) continue
    const source = item.source === 'user' ? 'user' : 'posting'
    const evidence = source === 'posting'
      ? (Array.isArray(item.evidence) ? item.evidence : [])
          .filter(e => e && typeof e.text === 'string' && e.text.trim() && Number.isInteger(e.start) && Number.isInteger(e.end) && e.end > e.start)
          .slice(0, MAX_EVIDENCE)
          .map(e => ({ text: e.text.slice(0, EVIDENCE_TEXT_MAX), start: e.start, end: e.end }))
      : []
    if (source === 'posting' && !evidence.length) continue
    competencies.push({ id: item.id, name, description: cleanText(item.description, DESCRIPTION_MAX), source, evidence })
  }
  return competencies.length ? { competencies } : null
}

// AI 입력용 역량 목록 (id, 이름, 설명, 공고 인용 문장)
function contextForModel(jobContext) {
  return jobContext.competencies.map(c => ({
    id: c.id,
    name: c.name,
    description: c.description,
    postingQuotes: c.evidence.map(e => e.text),
    source: c.source
  }))
}

/*
 * 질문 근거 검증: { competencyId, quote } → 확정 역량의 공고 인용 안에서 찾으면
 * { competencyId, competencyName, source: 'posting', text, start, end } (start·end는 공고 원문 기준)
 * 사용자가 직접 넣은 역량이면 인용 없이 { competencyId, competencyName, source: 'user' }. 확인되지 않으면 null.
 */
function verifyBasis(raw, jobContext) {
  if (!raw || !jobContext) return null
  const competency = jobContext.competencies.find(c => c.id === raw.competencyId)
  if (!competency) return null
  if (competency.source === 'user') return { competencyId: competency.id, competencyName: competency.name, source: 'user' }
  for (const evidence of competency.evidence) {
    const found = locateQuote(evidence.text, raw.quote)
    if (found) {
      return {
        competencyId: competency.id,
        competencyName: competency.name,
        source: 'posting',
        text: found.text,
        start: evidence.start + found.start,
        end: evidence.start + found.end
      }
    }
  }
  return null
}

// 직무 연결(A안): 확정 역량에 있는 id만 인정합니다. 없으면 null.
function verifyLinkedCompetency(id, jobContext) {
  if (!jobContext || typeof id !== 'string') return null
  return jobContext.competencies.some(c => c.id === id) ? id : null
}

module.exports = {
  POSTING_LIMITS,
  MAX_COMPETENCIES,
  JOB_POSTING_STAGES,
  INSTRUCTION_PATTERNS,
  isInstructionLike,
  preparePosting,
  verifyExtraction,
  cleanJobContext,
  contextForModel,
  verifyBasis,
  verifyLinkedCompetency
}
