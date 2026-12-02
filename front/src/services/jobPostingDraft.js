/*
 * 채용공고 초안 저장 (이 브라우저, localStorage 'ai_career_coach_job_posting_draft_v1', 데모 모드에서는 데모 공간)
 * { version: 1, posting, analysis, competencies, confirmed, savedAt }
 * "공고 지우기"로 지웁니다.
 */
import { appLocalStorage } from './appStorage.js'

export const JOB_POSTING_DRAFT_KEY = 'ai_career_coach_job_posting_draft_v1'

export function loadJobPostingDraft() {
  try {
    const saved = JSON.parse(appLocalStorage().getItem(JOB_POSTING_DRAFT_KEY) || 'null')
    if (saved?.version === 1 && typeof saved.posting === 'string' && Array.isArray(saved.competencies)) return saved
  } catch (error) {
    console.warn('채용공고 초안 읽기 실패:', error)
  }
  return null
}

export function saveJobPostingDraft({ posting, analysis, competencies, confirmed }) {
  try {
    appLocalStorage().setItem(JOB_POSTING_DRAFT_KEY, JSON.stringify({ version: 1, posting, analysis: analysis || null, competencies: competencies || [], confirmed: Boolean(confirmed), savedAt: new Date().toISOString() }))
    return true
  } catch (error) {
    console.warn('채용공고 초안 저장 실패:', error)
    return false
  }
}

export function clearJobPostingDraft() {
  try {
    appLocalStorage().removeItem(JOB_POSTING_DRAFT_KEY)
    return true
  } catch (error) {
    console.warn('채용공고 초안 삭제 실패:', error)
    return false
  }
}
