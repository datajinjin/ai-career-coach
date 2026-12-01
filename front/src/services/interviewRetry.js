/*
 * 재도전 기록 저장·복원
 *
 * - 저장: localStorage 'interview_ai_retry_v1' (데모 모드에서는 데모 전용 공간)
 * - 같은 면접(종합 피드백·1회차 평가와 같은 서명)이고 루브릭 버전이 같을 때만 복원합니다.
 * - 면접 기록·종합 피드백·1회차 평가 저장본은 건드리지 않습니다.
 */
import rubric from '../data/interviewRubric.json'
import { appLocalStorage } from './appStorage.js'
import { createFeedbackSignature } from './interviewDraft.js'
import { addAttempt, emptyRetryStore, isValidRetryStore } from './retryStore.mjs'

export const RETRY_STORAGE_KEY = 'interview_ai_retry_v1'

export function loadRetries(settings, history) {
  const signature = createFeedbackSignature(settings, history)
  if (!signature) return null
  try {
    const raw = appLocalStorage().getItem(RETRY_STORAGE_KEY)
    const store = raw ? JSON.parse(raw) : null
    return isValidRetryStore(store, signature, rubric.version) ? store : emptyRetryStore(signature, rubric.version)
  } catch (error) {
    console.error('재도전 기록 복원 오류:', error)
    return emptyRetryStore(signature, rubric.version)
  }
}

// 새 회차를 저장하고 갱신된 기록을 돌려줍니다. 한도 초과·저장 실패면 null.
export function saveRetryAttempt(store, number, answer, item) {
  const next = addAttempt(store, number, answer, item)
  if (!next) return null
  try {
    appLocalStorage().setItem(RETRY_STORAGE_KEY, JSON.stringify(next))
  } catch (error) {
    console.error('재도전 기록 저장 오류:', error)
    // 저장하지 못해도 이번 화면에서는 결과를 보여 줍니다.
  }
  return next
}
