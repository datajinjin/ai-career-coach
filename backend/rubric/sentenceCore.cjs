'use strict'

/*
 * 문장 나누기와 문장 번호 기반 인용 찾기 (자기소개서 평가·채용공고 분석이 함께 씁니다)
 *
 * - 글을 문장으로 나눠 번호(s1, s2, …)와 원문 위치를 서버가 보관합니다.
 * - 인용 { sentence, quote }는 ① 그 문장 안에서 찾고, ② 없으면 글 전체에서 딱 한 번 나올 때만 인정합니다.
 *   (②로 찾은 수는 stats.relocated에 셉니다)
 * - allowRange(start, end)를 주면 그 범위로 허용된 위치만 인정합니다(예: 걸러낸 문장 제외).
 */
const { locateQuote, locateUniqueQuote } = require('./evidenceCore.cjs')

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
function createLocator(sentences, stats, allowRange = null) {
  const byId = new Map(sentences.map(sentence => [sentence.id, sentence]))
  const allowed = found => (found && (!allowRange || allowRange(found.start, found.end)) ? found : null)
  return (answer, item) => {
    const quote = typeof item === 'string' ? item : item?.quote
    const sentence = typeof item === 'object' && item ? byId.get(item.sentence) : null
    if (sentence) {
      const found = locateQuote(answer.slice(sentence.start, sentence.end), quote)
      const range = found ? { text: found.text, start: found.start + sentence.start, end: found.end + sentence.start } : null
      if (allowed(range)) return range
    }
    const unique = allowed(locateUniqueQuote(answer, quote))
    if (unique && stats) stats.relocated++
    return unique
  }
}

module.exports = { splitSentences, createLocator }
