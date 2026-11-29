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

// ===== 루브릭 평가 (W3) =====
// 샘플의 문항 평가를 서버(/api/interview/evaluate)와 같은 형식으로 만듭니다.
// - 인용 위치(start, end)는 답변에서 직접 찾아 넣고, 찾지 못한 인용은 버립니다.
// - 적용되지 않는 기준은 '해당 없음', STAR는 경험·협업 질문에만 둡니다. (서버의 evaluationCore와 같은 규칙)
const LEVELS = ['좋음', '보통', '보완 필요', '판단 보류']

function stageGroupFor(rubric, stage, number) {
  return rubric.stageGroups.find(group => group.stages.includes(stage)) ||
    rubric.stageGroups.find(group => group.questionNumbers.includes(number)) ||
    null
}

function locate(answer, text) {
  if (typeof text !== 'string' || !text) return null
  const start = answer.indexOf(text)
  return start < 0 ? null : { text, start, end: start + text.length }
}

export function buildDemoEvaluationItem(scenario, rubric, request) {
  const number = request?.number
  const turn = scenario.interview.turns.find(item => item.number === number)
  const group = stageGroupFor(rubric, request?.stage, number)
  if (group?.excluded) {
    return { number, status: 'done', excluded: true, criteria: [], star: null, oneFix: '', rewriteTemplate: '' }
  }
  const attempt = turn?.attempts.find(item => item.answer === request?.answer)
  const sample = attempt?.evaluation
  if (!sample) {
    return { number, status: 'failed', excluded: false, message: '이 답변의 샘플 평가가 데모에 없어요.' }
  }
  const answer = attempt.answer
  const applicable = group ? group.criteria : rubric.criteria.map(item => item.id)
  const criteria = rubric.criteria.map(({ id }) => {
    if (!applicable.includes(id)) return { id, level: '해당 없음', evidence: [], missing: [], reason: '', nextStep: '' }
    const value = sample.criteria.find(item => item.id === id)
    if (!value) return { id, level: '판단 보류', evidence: [], missing: [], reason: '이 기준의 평가 결과를 받지 못했어요.', nextStep: '' }
    const level = LEVELS.includes(value.level) ? value.level : '판단 보류'
    return {
      id,
      level,
      evidence: (value.evidence || []).map(text => locate(answer, text)).filter(Boolean).slice(0, 2).sort((a, b) => a.start - b.start),
      missing: level === '보완 필요' ? (value.missing || []) : [],
      reason: value.reason || '',
      nextStep: level === '좋음' ? '' : (value.nextStep || '')
    }
  })
  let star = null
  if (group ? group.starApplies : true) {
    star = {}
    for (const key of ['situation', 'task', 'action', 'result']) {
      const part = sample.star?.[key] || { state: '없음', evidence: null }
      const evidence = part.state === '없음' ? null : locate(answer, part.evidence)
      star[key] = { state: part.state === '있음' && !evidence ? '부족' : part.state, evidence }
    }
  }
  return { number, status: 'done', excluded: false, criteria, star, oneFix: sample.oneFix || '', rewriteTemplate: sample.rewriteTemplate || '' }
}

export function demoSpotlightQuestion(scenario) {
  return scenario?.interview?.evaluation?.spotlightQuestion || null
}
