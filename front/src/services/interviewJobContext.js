/*
 * 이번 면접의 채용공고 맞춤 정보 (localStorage 'ai_career_coach_interview_job_context_v1', 데모 모드에서는 데모 공간)
 * { version: 1, company, position, personality, firstQuestion, context: { competencies }, bases: { "7": basis | null } }
 * - 자기소개서 연결 정보(ai_career_coach_interview_resume_context_v1)와 같은 방식으로,
 *   설정 3개와 첫 질문이 같을 때만 복원합니다. 면접 기록(interview_ai_draft_v2)·서명 함수는 바꾸지 않습니다.
 * - 공고 없이 새 면접을 시작하면 지웁니다. 저장 기록 삭제(deleteInterviewDraft)도 이 키를 지웁니다.
 */
import { appLocalStorage } from './appStorage.js'

export const INTERVIEW_JOB_CONTEXT_KEY = 'ai_career_coach_interview_job_context_v1'

function read() {
  try {
    const saved = JSON.parse(appLocalStorage().getItem(INTERVIEW_JOB_CONTEXT_KEY) || 'null')
    return saved?.version === 1 && saved.context?.competencies?.length ? saved : null
  } catch {
    return null
  }
}

const sameInterview = (saved, settings, firstQuestion) => Boolean(saved && settings &&
  saved.company === settings.company && saved.position === settings.position &&
  saved.personality === settings.personality && saved.firstQuestion === firstQuestion)

export function rememberJobContext(context, settings, firstQuestion) {
  try {
    if (!context) {
      appLocalStorage().removeItem(INTERVIEW_JOB_CONTEXT_KEY)
      return
    }
    appLocalStorage().setItem(INTERVIEW_JOB_CONTEXT_KEY, JSON.stringify({
      version: 1,
      company: settings.company,
      position: settings.position,
      personality: settings.personality,
      firstQuestion,
      context,
      bases: {}
    }))
  } catch (error) {
    console.warn('채용공고 맞춤 정보 저장 실패:', error)
  }
}

// 이 면접(설정 + 첫 질문)의 맞춤 정보: { context, bases } 또는 null
export function loadJobContext(settings, firstQuestion) {
  const saved = read()
  return sameInterview(saved, settings, firstQuestion) ? { context: saved.context, bases: saved.bases || {} } : null
}

// 질문 번호별 근거를 기록합니다. (basis가 null이면 "근거를 확인하지 못함")
export function saveJobBasis(settings, firstQuestion, number, basis) {
  try {
    const saved = read()
    if (!sameInterview(saved, settings, firstQuestion)) return
    saved.bases = { ...(saved.bases || {}), [String(number)]: basis || null }
    appLocalStorage().setItem(INTERVIEW_JOB_CONTEXT_KEY, JSON.stringify(saved))
  } catch (error) {
    console.warn('질문 근거 저장 실패:', error)
  }
}
