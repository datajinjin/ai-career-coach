/*
 * 자기소개서 근거 평가 저장 형식과 확인 규칙 (저장소·네트워크 접근 없음, Node 테스트에서도 사용)
 *
 * 저장 형식 (localStorage 'ai_career_coach_resume_evaluation_v1'):
 *   { version: 1, rubricVersion, entries: { "<문항 id>": [{ signature, evaluatedAt, evaluation }] } }
 * - signature: 기업|직무|문항|답변(앞뒤 공백 제외)의 해시. 내용이 하나라도 다르면 저장본을 쓰지 않습니다.
 * - 문항마다 최근 MAX_PER_ENTRY개를 보관합니다. (첨삭본 반영 후 '되돌리기'로 원래 답변이 돌아오면 원래 평가를 다시 보여 주기 위해)
 * - 루브릭 버전이 다르면 저장본 전체를 쓰지 않습니다.
 */
import { textHash } from './textHash.mjs'

export const MAX_PER_ENTRY = 2

export function evaluationPayload({ company, position, question, answer }) {
  const clean = value => (typeof value === 'string' ? value.trim() : '')
  return { company: clean(company), position: clean(position), question: clean(question), answer: clean(answer) }
}

export function evaluationSignature(payload) {
  const { company, position, question, answer } = evaluationPayload(payload)
  return textHash(JSON.stringify([company, position, question, answer]))
}

export function emptyEvaluationStore(rubricVersion) {
  return { version: 1, rubricVersion, entries: {} }
}

export function readEvaluationStore(raw, rubricVersion) {
  try {
    const store = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (store?.version === 1 && store.rubricVersion === rubricVersion && store.entries && typeof store.entries === 'object' && !Array.isArray(store.entries)) {
      return store
    }
  } catch {
    // 손상된 저장본은 쓰지 않습니다.
  }
  return emptyEvaluationStore(rubricVersion)
}

// 평가 결과가 이 답변·이 루브릭에 대한 것인지 확인합니다.
export function isUsableEvaluation(evaluation, answer, rubricVersion) {
  const text = typeof answer === 'string' ? answer.trim() : ''
  return Boolean(
    evaluation &&
    evaluation.rubricVersion === rubricVersion &&
    evaluation.item?.status === 'done' &&
    Array.isArray(evaluation.item.criteria) &&
    evaluation.answerLength === text.length &&
    evaluation.answerHash === textHash(text)
  )
}

export function findEvaluation(store, entryId, payload) {
  const signature = evaluationSignature(payload)
  const list = store?.entries?.[String(entryId)]
  const found = Array.isArray(list) ? list.find(record => record?.signature === signature) : null
  return found && isUsableEvaluation(found.evaluation, payload.answer, store.rubricVersion) ? found.evaluation : null
}

export function addEvaluation(store, entryId, payload, evaluation, evaluatedAt = new Date().toISOString()) {
  const key = String(entryId)
  const signature = evaluationSignature(payload)
  const previous = (store.entries[key] || []).filter(record => record?.signature !== signature)
  return {
    ...store,
    entries: { ...store.entries, [key]: [{ signature, evaluatedAt, evaluation }, ...previous].slice(0, MAX_PER_ENTRY) }
  }
}

export function withoutEntry(store, entryId) {
  const entries = { ...store.entries }
  delete entries[String(entryId)]
  return { ...store, entries }
}
