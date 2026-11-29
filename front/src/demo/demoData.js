/*
 * 데모 샘플 시나리오 불러오기와 데모 저장 공간 준비
 * (데모 모드에서만 불러오는 별도 파일입니다)
 */
import { appLocalStorage, appSessionStorage } from '../services/appStorage.js'

const RESUME_DRAFT_KEY = 'ai_career_coach_resume_draft_v1'
const POSTURE_KEY = 'interview_ai_posture_summary_v1'
const EXPRESSION_KEY = 'interview_ai_expression_summary_v1'

let scenarioPromise = null
let scenarioCache = null

export function loadDemoScenario() {
  if (!scenarioPromise) {
    scenarioPromise = import(/* webpackChunkName: "demo" */ './scenarios/dataAnalyst.js')
      .then(module => {
        scenarioCache = module.default
        return scenarioCache
      })
  }
  return scenarioPromise
}

// 이미 불러온 뒤에만 쓸 수 있는 동기 접근 (없으면 null)
export function getLoadedScenario() {
  return scenarioCache
}

// 면접 식별값: 자세·표정 기록이 이번 면접의 것인지 확인할 때 화면이 쓰는 값과 같은 형식
export function interviewIdentity(scenario) {
  const { company, position, personality } = scenario.interview.settings
  return JSON.stringify({
    company,
    position,
    personality,
    firstQuestion: scenario.interview.turns[0].question
  })
}

// 데모 시작 시 샘플 자기소개서 초안을 데모 저장 공간에 넣습니다. (실제 저장 키에는 쓰지 않음)
export function seedDemoResume(scenario) {
  const storage = appLocalStorage()
  if (storage.getItem(RESUME_DRAFT_KEY)) return
  storage.setItem(RESUME_DRAFT_KEY, JSON.stringify({
    version: 1,
    company: scenario.target.company,
    position: scenario.target.position,
    entries: scenario.resume.entries.map(item => ({ id: item.id, question: item.question, answer: item.answer })),
    savedAt: new Date().toISOString()
  }))
}

// 면접이 시작될 때 샘플 자세·표정 요약을 데모 저장 공간에 넣습니다.
export function seedDemoIndicators(scenario) {
  const identity = interviewIdentity(scenario)
  const now = new Date().toISOString()
  const storage = appSessionStorage()
  storage.setItem(POSTURE_KEY, JSON.stringify({
    ...scenario.interview.posture,
    identity,
    createdAt: now,
    updatedAt: now,
    lastQuestionNumber: scenario.interview.totalQuestions
  }))
  storage.setItem(EXPRESSION_KEY, JSON.stringify({
    ...scenario.interview.expression,
    sessionId: identity
  }))
}

// 데모 면접실에서 질문 번호에 맞는 샘플 답변 (재도전 전 1회차 답변)
export function demoAnswerFor(scenario, questionNumber) {
  const turn = scenario?.interview?.turns?.find(item => item.number === questionNumber)
  return turn?.attempts?.[0]?.answer || ''
}

// 데모 면접에 넘길 자기소개서 연계 정보
export function demoResumeContext(scenario) {
  return {
    company: scenario.target.company,
    position: scenario.target.position,
    selectedEntryId: scenario.resume.entries[0].id,
    entries: scenario.resume.entries.map(item => ({ id: item.id, question: item.question, answer: item.answer }))
  }
}

export function demoSourceLabel(scenario) {
  if (scenario?.meta?.source === 'captured') {
    const date = scenario.meta.capturedAt ? ` (${scenario.meta.capturedAt} 생성)` : ''
    return `실제 AI가 생성한 응답을 저장해 둔 샘플이에요${date}.`
  }
  return '데모를 위해 예시로 작성한 샘플이에요. 실제 AI 결과가 아니에요.'
}
