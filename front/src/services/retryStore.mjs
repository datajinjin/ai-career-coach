/*
 * 재도전 기록 데이터 다루기 (저장소 접근 없음, Node 테스트에서도 사용)
 *
 * 형식: { version: 1, signature, rubricVersion, questions: { "4": { attempts: [{ attempt: 2, answer, evaluatedAt, item }] } } }
 * - 1회차 답변·평가는 기존 면접 기록·평가 저장본에 있으므로 여기에는 2회차부터만 저장합니다.
 * - 문항당 재도전은 MAX_RETRIES회(2~4회차)까지입니다.
 */
export const MAX_RETRIES = 3

export function emptyRetryStore(signature, rubricVersion) {
  return { version: 1, signature, rubricVersion, questions: {} }
}

function isValidAttempt(attempt, index) {
  return Boolean(
    attempt &&
    attempt.attempt === index + 2 &&
    typeof attempt.answer === 'string' &&
    attempt.answer.trim() &&
    attempt.item &&
    attempt.item.status === 'done' &&
    Array.isArray(attempt.item.criteria)
  )
}

export function isValidRetryStore(store, signature, rubricVersion) {
  if (!store || store.version !== 1 || store.signature !== signature || store.rubricVersion !== rubricVersion) return false
  if (!store.questions || typeof store.questions !== 'object' || Array.isArray(store.questions)) return false
  return Object.entries(store.questions).every(([number, entry]) =>
    /^\d+$/.test(number) &&
    Array.isArray(entry?.attempts) &&
    entry.attempts.length <= MAX_RETRIES &&
    entry.attempts.every(isValidAttempt)
  )
}

export function attemptsFor(store, number) {
  return store?.questions?.[String(number)]?.attempts || []
}

export function remainingRetries(store, number) {
  return Math.max(0, MAX_RETRIES - attemptsFor(store, number).length)
}

// 새 회차를 더한 새 기록을 돌려줍니다. 한도를 넘으면 null.
export function addAttempt(store, number, answer, item, evaluatedAt = new Date().toISOString()) {
  const attempts = attemptsFor(store, number)
  if (attempts.length >= MAX_RETRIES) return null
  const next = { attempt: attempts.length + 2, answer, evaluatedAt, item }
  return {
    ...store,
    questions: { ...store.questions, [String(number)]: { attempts: [...attempts, next] } }
  }
}
