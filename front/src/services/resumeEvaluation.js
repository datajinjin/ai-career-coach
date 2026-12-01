/*
 * 자기소개서 근거 인용 평가: 요청과 브라우저 저장
 *
 * - 요청: POST /api/resume/evaluate (데모 모드에서는 apiFetch가 데모 응답기로 보냄)
 * - 저장: localStorage 'ai_career_coach_resume_evaluation_v1' (데모 모드에서는 데모 전용 공간)
 *   형식과 확인 규칙은 resumeEvaluationStore.mjs를 보세요.
 * - 기존 초안·되돌리기 보관본·면접 연결 저장값은 건드리지 않습니다.
 */
import rubric from '../data/resumeRubric.json'
import { apiFetch } from './apiFetch.js'
import { appLocalStorage } from './appStorage.js'
import { API_BASE_URL } from './interviewApi.js'
import { addEvaluation, emptyEvaluationStore, evaluationPayload, findEvaluation, isUsableEvaluation, readEvaluationStore, withoutEntry } from './resumeEvaluationStore.mjs'

export const RESUME_EVALUATION_STORAGE_KEY = 'ai_career_coach_resume_evaluation_v1'
export const RESUME_EVALUATION_API_URL = `${API_BASE_URL}/api/resume/evaluate`
export const MAX_EVALUATION_ANSWER = rubric.inputLimits.maxAnswer

function readStore() {
  try {
    return readEvaluationStore(appLocalStorage().getItem(RESUME_EVALUATION_STORAGE_KEY), rubric.version)
  } catch (error) {
    console.warn('근거 평가 저장본 읽기 실패:', error)
    return emptyEvaluationStore(rubric.version)
  }
}

function writeStore(store) {
  if (Object.keys(store.entries).length === 0) appLocalStorage().removeItem(RESUME_EVALUATION_STORAGE_KEY)
  else appLocalStorage().setItem(RESUME_EVALUATION_STORAGE_KEY, JSON.stringify(store))
}

export function loadResumeEvaluation(entryId, payload) {
  return findEvaluation(readStore(), entryId, evaluationPayload(payload))
}

export function saveResumeEvaluation(entryId, payload, evaluation) {
  try {
    writeStore(addEvaluation(readStore(), entryId, evaluationPayload(payload), evaluation))
    return true
  } catch (error) {
    console.error('근거 평가 저장 실패:', error)
    return false
  }
}

export function removeResumeEvaluation(entryId) {
  try {
    const store = readStore()
    if (!(String(entryId) in store.entries)) return true
    writeStore(withoutEntry(store, entryId))
    return true
  } catch (error) {
    console.warn('근거 평가 저장본 삭제 실패:', error)
    return false
  }
}

export function clearResumeEvaluations() {
  try {
    appLocalStorage().removeItem(RESUME_EVALUATION_STORAGE_KEY)
    return true
  } catch (error) {
    console.warn('근거 평가 저장본 전체 삭제 실패:', error)
    return false
  }
}

// 근거 평가를 요청합니다. 성공하면 evaluation, 실패하면 Error(message)를 던집니다.
export async function requestResumeEvaluation(payload, signal) {
  const body = evaluationPayload(payload)
  const response = await apiFetch(RESUME_EVALUATION_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal
  })
  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }
  if (!response.ok || data?.success !== true || !data.evaluation) {
    throw new Error(data?.message || '근거 평가를 만들지 못했어요. 잠시 후 다시 시도해 주세요.')
  }
  if (!isUsableEvaluation(data.evaluation, body.answer, rubric.version)) {
    throw new Error('근거 평가 결과가 지금 답변과 맞지 않아요. 다시 시도해 주세요.')
  }
  return data.evaluation
}
