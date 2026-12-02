/*
 * 채용공고 핵심 역량 추출 요청 (POST /api/job-posting/analyze, 데모 모드에서는 apiFetch가 데모 응답기로 보냄)
 * 결과는 확정이 아니며, 사용자가 화면에서 확인·수정·체크해야 면접에 반영됩니다.
 */
import { apiFetch } from './apiFetch.js'
import { API_BASE_URL } from './interviewApi.js'
import { analysisMatchesPosting } from './jobPostingStore.mjs'

export async function requestJobPostingAnalysis({ company, position, posting }, signal) {
  const body = { company: company.trim(), position: position.trim(), posting: posting.trim() }
  const response = await apiFetch(`${API_BASE_URL}/api/job-posting/analyze`, {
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
  if (!response.ok || data?.success !== true || !data.analysis) {
    throw new Error(data?.message || '공고에서 역량을 뽑지 못했어요. 잠시 후 다시 시도해 주세요.')
  }
  if (!analysisMatchesPosting(data.analysis, body.posting)) {
    throw new Error('분석 결과가 지금 공고와 맞지 않아요. 다시 시도해 주세요.')
  }
  return data.analysis
}
