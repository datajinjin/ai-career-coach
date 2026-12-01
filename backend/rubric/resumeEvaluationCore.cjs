'use strict'

/*
 * 자기소개서 근거 인용 평가: 문항 유형 분류, 문장 나누기, 인용 검증
 *
 * 면접 평가와 같은 검증 규칙(rubric/evidenceCore.cjs)을 쓰고, 긴 글을 위해 아래를 더합니다.
 * 1. 답변을 문장으로 나눠 번호(s1, s2, …)와 원문 위치를 서버가 보관합니다.
 *    AI에는 번호 붙은 문장을 보내고, 인용은 { sentence, quote }로 받습니다.
 * 2. 인용 위치 찾기
 *    ① AI가 말한 문장 안에서 찾으면 그 위치를 씁니다.
 *    ② 없으면 답변 전체에서 딱 한 번 나올 때만 인정합니다(다른 문장으로 옮긴 인용, relocated).
 *    ③ 그 밖에는 버립니다. (같은 구절이 두 번 이상 나오면 어느 쪽인지 알 수 없기 때문)
 * 3. 문항 유형은 질문 문구의 낱말로 정하고(규칙 기반, 실행할 때마다 같음), 유형에 맞지 않는 기준은 '해당 없음'입니다.
 *
 * 위치(start, end)는 앞뒤 공백을 뺀(trim) 답변 기준입니다.
 */

const rubric = require('./resumeRubric.json')
const {
  cleanText,
  locateQuote,
  locateUniqueQuote,
  verifyCriterion,
  verifyStar,
  notApplicableCriterion,
  MAX_EVIDENCE
} = require('./evidenceCore.cjs')

const CRITERION_IDS = rubric.criteria.map(item => item.id)

// 질문 문구로 문항 유형을 정합니다. 여러 유형이면 기준을 합칩니다.
function classifyQuestion(question) {
  const text = typeof question === 'string' ? question.normalize('NFC') : ''
  const matched = rubric.questionTypes.filter(type => type.keywords.some(keyword => text.includes(keyword)))
  const types = matched.length ? matched : [rubric.defaultQuestionType]
  const union = new Set(types.flatMap(type => type.criteria))
  return {
    ids: types.map(type => type.id),
    label: types.map(type => type.name).join('·'),
    criteria: CRITERION_IDS.filter(id => union.has(id)),
    starApplies: types.some(type => type.starApplies),
    notes: types.map(type => type.note).filter(Boolean)
  }
}

// 문장 끝: 마침표·물음표·느낌표(와 닫는 따옴표·괄호) 뒤 공백, 또는 줄바꿈
// 반환: [{ id, start, end, text }] (원문 위치, 빈 문장 제외)
function splitSentences(answer) {
  const text = typeof answer === 'string' ? answer : ''
  const sentences = []
  let start = 0
  const push = end => {
    let s = start
    let e = end
    while (s < e && /\s/.test(text[s])) s++
    while (e > s && /\s/.test(text[e - 1])) e--
    if (e > s) sentences.push({ id: `s${sentences.length + 1}`, start: s, end: e, text: text.slice(s, e) })
  }
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (char === '\n') {
      push(index)
      start = index + 1
      continue
    }
    if (/[.!?。…]/.test(char)) {
      let end = index + 1
      while (end < text.length && /[.!?。…"'”’)\]]/.test(text[end])) end++
      if (end >= text.length || /\s/.test(text[end])) {
        push(end)
        start = end
        index = end - 1
      }
    }
  }
  push(text.length)
  return sentences
}

// { sentence, quote } 인용을 찾는 함수를 만듭니다. stats.relocated에 옮겨 찾은 수를 셉니다.
function createLocator(sentences, stats) {
  const byId = new Map(sentences.map(sentence => [sentence.id, sentence]))
  return (answer, item) => {
    const quote = typeof item === 'string' ? item : item?.quote
    const sentence = typeof item === 'object' && item ? byId.get(item.sentence) : null
    if (sentence) {
      const found = locateQuote(answer.slice(sentence.start, sentence.end), quote)
      if (found) return { text: found.text, start: found.start + sentence.start, end: found.end + sentence.start }
    }
    const unique = locateUniqueQuote(answer, quote)
    if (unique && stats) stats.relocated++
    return unique
  }
}

// AI가 낸 인용 수 (적용 기준의 인용 최대 2개 + STAR가 적용될 때 STAR 인용)
function countQuotes(raw, applicable, starApplies) {
  let count = 0
  for (const criterion of Array.isArray(raw?.criteria) ? raw.criteria : []) {
    if (applicable.includes(criterion?.id)) {
      count += (Array.isArray(criterion.evidence) ? criterion.evidence : [])
        .filter(item => item && (typeof item === 'string' ? item : item.quote))
        .slice(0, MAX_EVIDENCE).length
    }
  }
  if (starApplies) {
    for (const part of Object.values(raw?.star || {})) if (part?.quote && part.state !== '없음') count += 1
  }
  return count
}

function countVerified(item) {
  let count = 0
  for (const criterion of item.criteria || []) count += criterion.evidence.length
  for (const part of Object.values(item.star || {})) if (part?.evidence) count += 1
  return count
}

/*
 * AI가 돌려준 자기소개서 평가 하나를 검증·정리합니다.
 * input: { question, answer(trim된 답변) }  raw: AI 출력
 * 반환: { item, questionType, stats: { quotesReturned, quotesVerified, quotesRelocated, sentenceCount } }
 */
function verifyResumeItem(input, raw, sentences = splitSentences(input.answer)) {
  const type = classifyQuestion(input.question)
  const counter = { relocated: 0 }
  const locate = createLocator(sentences, counter)
  const rawCriteria = Array.isArray(raw?.criteria) ? raw.criteria : []
  const criteria = rubric.criteria.map(({ id }) => {
    if (!type.criteria.includes(id)) return notApplicableCriterion(id)
    return verifyCriterion(input.answer, id, rawCriteria.find(entry => entry?.id === id), locate)
  })
  const star = type.starApplies
    ? verifyStar(input.answer, raw?.star, locate, part => (part.quote ? [{ sentence: part.sentence, quote: part.quote }] : []))
    : null
  const item = {
    status: 'done',
    criteria,
    star,
    oneFix: cleanText(raw?.oneFix, 160),
    rewriteTemplate: cleanText(raw?.rewriteTemplate, 300)
  }
  return {
    item,
    questionType: { ids: type.ids, label: type.label, criteria: type.criteria, starApplies: type.starApplies, notes: type.notes },
    stats: {
      quotesReturned: countQuotes(raw, type.criteria, type.starApplies),
      quotesVerified: countVerified(item),
      quotesRelocated: counter.relocated,
      sentenceCount: sentences.length
    }
  }
}

// 답변 확인용 짧은 해시 (FNV-1a 32비트, UTF-16 코드 단위). 프런트의 services/textHash.mjs와 같은 값을 냅니다.
function textHash(value) {
  let hash = 0x811c9dc5
  const text = typeof value === 'string' ? value : ''
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}

module.exports = {
  rubric,
  CRITERION_IDS,
  classifyQuestion,
  splitSentences,
  createLocator,
  verifyResumeItem,
  textHash
}
