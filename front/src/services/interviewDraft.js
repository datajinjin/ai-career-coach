/*
 * AI CAREER COACH
 * 면접 임시 저장 및 AI 피드백 관리
 */

import { appLocalStorage } from './appStorage.js'

const STORAGE_KEY = 'interview_ai_draft_v2'
const LEGACY_STORAGE_KEY = 'interview_ai_draft_v1'
const FEEDBACK_STORAGE_KEY = 'interview_ai_feedback_v1'

const CURRENT_VERSION = 2
const FEEDBACK_VERSION = 1

const MAX_QUESTIONS = 30
const MAX_ANSWER_LENGTH = 2000
const MAX_QUESTION_LENGTH = 1000

// ==========================================
// 1. 공통 검증
// ==========================================

function isValidText(value, maxLength) {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= maxLength
  )
}

function isOptionalText(value, maxLength) {
  return (
    typeof value === 'string' &&
    value.length <= maxLength
  )
}

// ==========================================
// 2. 면접 설정 검증
// ==========================================

function normalizeSettings(settings) {
  if (
    !settings ||
    typeof settings !== 'object' ||
    Array.isArray(settings)
  ) {
    return null
  }

  const { company, position, personality } = settings

  if (
    !isValidText(company, 100) ||
    !isValidText(position, 100) ||
    !isValidText(personality, 50)
  ) {
    return null
  }

  return {
    company,
    position,
    personality
  }
}

// ==========================================
// 3. 질문과 답변 검증
// ==========================================

function normalizeHistory(history, totalQuestions) {
  if (
    !Array.isArray(history) ||
    history.length > totalQuestions
  ) {
    return null
  }

  const normalized = []

  for (let index = 0; index < history.length; index++) {
    const item = history[index]

    if (
      !item ||
      typeof item !== 'object' ||
      Array.isArray(item)
    ) {
      return null
    }

    if (item.number !== index + 1) {
      return null
    }

    if (
      !isValidText(item.question, MAX_QUESTION_LENGTH) ||
      !isValidText(item.answer, MAX_ANSWER_LENGTH)
    ) {
      return null
    }

    const stage =
      typeof item.stage === 'string'
        ? item.stage
        : ''

    if (!isOptionalText(stage, 80)) {
      return null
    }

    normalized.push({
      number: item.number,
      stage,
      question: item.question,
      answer: item.answer
    })
  }

  return normalized
}

// ==========================================
// 4. 면접실 데이터 검증
// ==========================================

function normalizeRoom(room) {
  if (
    !room ||
    typeof room !== 'object' ||
    Array.isArray(room)
  ) {
    return null
  }

  const totalQuestions = room.totalQuestions ?? 13
  const questionNumber = room.questionNumber ?? 1

  if (
    !Number.isInteger(totalQuestions) ||
    totalQuestions < 1 ||
    totalQuestions > MAX_QUESTIONS
  ) {
    return null
  }

  if (
    !Number.isInteger(questionNumber) ||
    questionNumber < 1 ||
    questionNumber > totalQuestions
  ) {
    return null
  }

  if (!isValidText(room.question, MAX_QUESTION_LENGTH)) {
    return null
  }

  const stage = room.stage ?? '아이스브레이킹'
  const answer = room.answer ?? ''
  const closingMessage = room.closingMessage ?? ''
  const completed = room.completed ?? false

  // 새 기능: 선택된 면접관 음성
  // 기존 저장 파일에는 없을 수 있으므로 빈 문자열 허용
  const voiceGender = room.voiceGender ?? ''

  if (
    !isValidText(stage, 80) ||
    !isOptionalText(answer, MAX_ANSWER_LENGTH) ||
    !isOptionalText(closingMessage, 1000) ||
    typeof completed !== 'boolean' ||
    !['', 'male', 'female'].includes(voiceGender)
  ) {
    return null
  }

  const history = normalizeHistory(
    room.history ?? [],
    totalQuestions
  )

  if (!history) return null

  const expectedCount = completed
    ? totalQuestions
    : questionNumber - 1

  if (history.length !== expectedCount) {
    return null
  }

  if (
    completed &&
    !isValidText(closingMessage, 1000)
  ) {
    return null
  }

  return {
    question: room.question,
    stage,
    questionNumber,
    totalQuestions,
    history,
    answer,
    completed,
    closingMessage,
    voiceGender
  }
}

// ==========================================
// 5. 전체 저장 데이터 검증
// ==========================================

function normalizeDraft(data) {
  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data)
  ) {
    return null
  }

  if (
    data.version !== 1 &&
    data.version !== CURRENT_VERSION
  ) {
    return null
  }

  const settings = normalizeSettings(data.settings)
  const room = normalizeRoom(data.room)

  if (!settings || !room) {
    return null
  }

  const savedAt =
    typeof data.savedAt === 'string' &&
    !Number.isNaN(Date.parse(data.savedAt))
      ? data.savedAt
      : new Date().toISOString()

  return {
    version: CURRENT_VERSION,
    savedAt,
    settings,
    room
  }
}

function parseStoredDraft(raw) {
  if (!raw) return null

  try {
    return normalizeDraft(JSON.parse(raw))
  } catch (error) {
    console.warn('면접 저장 데이터 해석 실패:', error)
    return null
  }
}

// ==========================================
// 6. 면접 데이터 불러오기
// ==========================================

export function loadInterviewDraft() {
  try {
    const currentRaw = appLocalStorage().getItem(STORAGE_KEY)

    if (currentRaw) {
      const draft = parseStoredDraft(currentRaw)

      if (draft) return draft

      console.warn(
        '현재 면접 저장 데이터 형식이 올바르지 않습니다'
      )
    }

    const legacyRaw =
      appLocalStorage().getItem(LEGACY_STORAGE_KEY)

    if (!legacyRaw) return null

    const legacyDraft = parseStoredDraft(legacyRaw)

    if (!legacyDraft) return null

    try {
      appLocalStorage().setItem(
        STORAGE_KEY,
        JSON.stringify(legacyDraft)
      )

      appLocalStorage().removeItem(LEGACY_STORAGE_KEY)

      console.log(
        '기존 면접 데이터를 v2 형식으로 이전했습니다'
      )
    } catch (error) {
      console.warn('저장 형식 이전 실패:', error)
    }

    return legacyDraft

  } catch (error) {
    console.error('면접 불러오기 오류:', error)
    return null
  }
}

// ==========================================
// 7. 면접 진행 상태 저장
// ==========================================

export function saveInterviewDraft(settings, room) {
  try {
    const draft = normalizeDraft({
      version: CURRENT_VERSION,
      savedAt: new Date().toISOString(),
      settings,
      room
    })

    if (!draft) {
      console.warn(
        '올바르지 않은 면접 데이터는 저장하지 않습니다'
      )
      return null
    }

    appLocalStorage().setItem(
      STORAGE_KEY,
      JSON.stringify(draft)
    )

    appLocalStorage().removeItem(LEGACY_STORAGE_KEY)

    return draft

  } catch (error) {
    console.error('면접 저장 오류:', error)
    return null
  }
}

// ==========================================
// 8. AI 피드백 데이터 검증
// ==========================================

function isValidFeedback(feedback) {
  if (
    !feedback ||
    typeof feedback !== 'object' ||
    Array.isArray(feedback)
  ) {
    return false
  }

  if (
    !isValidText(feedback.summary, 5000) ||
    !isValidText(feedback.jobFit, 5000)
  ) {
    return false
  }

  const arrayFields = [
    'strengths',
    'improvements',
    'practiceTips'
  ]

  return arrayFields.every(field => {
    const items = feedback[field]

    return (
      Array.isArray(items) &&
      items.length > 0 &&
      items.length <= 12 &&
      items.every(item =>
        isValidText(item, 2000)
      )
    )
  })
}

// ==========================================
// 9. 면접과 피드백 연결
// ==========================================

// 루브릭 평가 저장(services/interviewEvaluation.js)도 같은 서명 규칙을 씁니다.
export function createFeedbackSignature(settings, history) {
  const validSettings = normalizeSettings(settings)

  if (!validSettings || !Array.isArray(history)) {
    return null
  }

  if (
    history.length < 1 ||
    history.length > MAX_QUESTIONS
  ) {
    return null
  }

  const validHistory = normalizeHistory(
    history,
    MAX_QUESTIONS
  )

  if (!validHistory) return null

  return JSON.stringify({
    settings: validSettings,
    history: validHistory
  })
}

// ==========================================
// 10. AI 피드백 저장
// ==========================================

export function saveInterviewFeedback(
  settings,
  history,
  feedback
) {
  try {
    const signature = createFeedbackSignature(
      settings,
      history
    )

    if (
      !signature ||
      !isValidFeedback(feedback)
    ) {
      console.warn('피드백 저장 데이터 검증 실패')
      return false
    }

    const record = {
      version: FEEDBACK_VERSION,
      savedAt: new Date().toISOString(),
      signature,

      feedback: {
        summary: feedback.summary,
        strengths: [...feedback.strengths],
        improvements: [...feedback.improvements],
        jobFit: feedback.jobFit,
        practiceTips: [...feedback.practiceTips]
      }
    }

    appLocalStorage().setItem(
      FEEDBACK_STORAGE_KEY,
      JSON.stringify(record)
    )

    return true

  } catch (error) {
    console.error('피드백 저장 오류:', error)
    return false
  }
}

// ==========================================
// 11. AI 피드백 복원
// ==========================================

export function loadInterviewFeedback(settings, history) {
  try {
    const signature = createFeedbackSignature(
      settings,
      history
    )

    if (!signature) return null

    const raw = appLocalStorage().getItem(
      FEEDBACK_STORAGE_KEY
    )

    if (!raw) return null

    const record = JSON.parse(raw)

    if (
      record.version !== FEEDBACK_VERSION ||
      record.signature !== signature ||
      !isValidFeedback(record.feedback)
    ) {
      return null
    }

    return record.feedback

  } catch (error) {
    console.error('피드백 복원 오류:', error)
    return null
  }
}

// ==========================================
// 12. 저장 기록 삭제
// ==========================================

export function deleteInterviewDraft() {
  try {
    appLocalStorage().removeItem(STORAGE_KEY)
    appLocalStorage().removeItem(LEGACY_STORAGE_KEY)
    appLocalStorage().removeItem(FEEDBACK_STORAGE_KEY)
    // 루브릭 평가 결과도 함께 지웁니다. (services/interviewEvaluation.js의 저장 키)
    appLocalStorage().removeItem('interview_ai_evaluation_v1')
    // 재도전 기록도 함께 지웁니다. (services/interviewRetry.js의 저장 키)
    appLocalStorage().removeItem('interview_ai_retry_v1')
    // 채용공고 맞춤 정보도 함께 지웁니다. (services/interviewJobContext.js의 저장 키)
    appLocalStorage().removeItem('ai_career_coach_interview_job_context_v1')

    return true

  } catch (error) {
    console.error('면접 기록 삭제 오류:', error)
    return false
  }
}
