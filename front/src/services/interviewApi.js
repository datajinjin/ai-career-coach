import { apiFetch } from './apiFetch.js'

// 백엔드 주소: front/.env 의 VUE_APP_API_BASE_URL, 없으면 로컬 개발 서버
export const API_BASE_URL =
  (process.env.VUE_APP_API_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '')

// 공통 API 요청 함수
export async function requestAPI(path, payload) {
  try {
    const response = await apiFetch(
      `${API_BASE_URL}${path}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      }
    )

    const data = await response.json()

    if (!response.ok || !data.success) {
      throw new Error(
        data.message || '서버 요청에 실패했습니다.'
      )
    }

    return data

  } catch (error) {
    console.error('API 요청 오류:', error)

    if (error instanceof TypeError) {
      throw new Error(
        '백엔드 서버에 연결할 수 없습니다.'
      )
    }

    throw error
  }
}

// 면접 설정 전달
export async function saveInterviewSettings(settings) {
  return requestAPI(
    '/api/interview/setup',
    settings
  )
}

// OpenAI 면접 질문 생성
export async function generateInterviewQuestion(settings) {
  return requestAPI(
    '/api/interview/question',
    settings
  )
}
