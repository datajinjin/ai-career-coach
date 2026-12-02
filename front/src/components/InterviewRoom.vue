<script setup>
import AppDemoBanner from './common/AppDemoBanner.vue'
import { isDemoMode } from '../demo/demoMode.js'
import { appLocalStorage } from '../services/appStorage.js'
import {
  ref,
  computed,
  watch,
  onMounted,
  onBeforeUnmount,
  nextTick
} from 'vue'

import { requestAPI } from '../services/interviewApi.js'
import { saveJobBasis } from '../services/interviewJobContext.js'
import InterviewResultView from './InterviewResultView.vue'
import FaceExpressionMonitor from './FaceExpressionMonitor.vue'
import InterviewerVoice from './InterviewerVoice.vue'
import InterviewerAvatar from './InterviewerAvatar.vue'
import AppButton from './common/AppButton.vue'
import AppNotice from './common/AppNotice.vue'
import AppConfirmDialog from './common/AppConfirmDialog.vue'
import {
  INTERVIEWERS,
  getRandomInterviewer
} from '../data/interviewers.js'
import {
  loadInterviewDraft,
  saveInterviewDraft
} from '../services/interviewDraft.js'

// =====================================
// 1. 기존 면접 데이터와 상태
// =====================================
const props = defineProps({
  company: { type: String, default: '' },
  position: { type: String, default: '' },
  personality: { type: String, default: '' },
  question: { type: String, default: '' },
  initialStage: { type: String, default: '아이스브레이킹' },
  initialQuestionNumber: { type: Number, default: 1 },
  totalQuestions: { type: Number, default: 13 },
  resumeContext: { type: Object, default: null },
  // 채용공고 맞춤 정보 { context: { competencies }, bases: { "7": basis | null } } (선택)
  jobInfo: { type: Object, default: null }
})

const emit = defineEmits(['back', 'open-resume'])
const currentQuestion = ref(props.question)
// 질문 번호별 공고 근거 (공고 반영 단계 질문만, null이면 근거를 확인하지 못함)
const jobBases = ref({ ...(props.jobInfo?.bases || {}) })
const currentBasis = computed(() => (
  props.jobInfo && Object.prototype.hasOwnProperty.call(jobBases.value, String(questionNumber.value))
    ? { value: jobBases.value[String(questionNumber.value)] }
    : null
))
const currentStage = ref(props.initialStage)
const questionNumber = ref(props.initialQuestionNumber)
const answer = ref('')
const history = ref([])
const loading = ref(false)
const errorMessage = ref('')
const completed = ref(false)
const closingMessage = ref('')
const showFeedback = ref(false)
// 표정 분석은 기존 UserCamera의 화면을 읽어 별도로 기록합니다.
const expressionSessionId = ref('')
const expressionSummary = ref(null)
const historyOpened = ref(false)
const storageAvailable = ref(true)

// =====================================
// 2. AI 면접관 음성 및 아바타
// =====================================
const voiceGender = ref('')
const voiceSpeaking = ref(false)
const voicePlayer = ref(null)
const interviewRootRef = ref(null)
let voiceSubtitleObserver = null

// 음성 패널의 안내 문구만 숨김 (음성 설정 자체는 그대로 유지)
function hideVoiceStyleSubtitle() {
  const panel = interviewRootRef.value?.querySelector('.voice-section .voice-panel')
  if (!panel) return
  panel.querySelectorAll('p, span, small, div').forEach(element => {
    if (element.children.length !== 0) return
    const text = element.textContent?.trim() || ''
    if (/스타일\s*·/.test(text) && /(여성|남성)/.test(text)) {
      element.hidden = true
    }
  })
}
const mouthLevel = ref(0)
const selectedInterviewer = ref(null)

const interviewerSpeech = computed(() =>
  completed.value ? closingMessage.value : currentQuestion.value
)

// 질문 음성이 재생된 순서를 기억해서, 실제로 음성이 끝났을 때만 자동 녹음을 시작합니다.
// 시작 전에 마이크를 선택한 경우에도 TTS가 끝나기 전에는 인식하지 않습니다.
function currentQuestionKey() {
  return `${questionNumber.value}::${currentQuestion.value}`
}

function handleSpeakingChange(value) {
  const speaking = Boolean(value)
  const wasSpeaking = voiceSpeaking.value
  voiceSpeaking.value = speaking

  if (speaking) {
    activeSpokenQuestionKey = currentQuestionKey()
    cancelPendingAutoMic()

    // 면접관 목소리가 출력되는 동안 마이크가 켜져 있지 않도록 보장
    if (recognition && (isListening.value || micStarting.value)) {
      recognition.abort()
      isListening.value = false
      micStarting.value = false
    }

    if (inputMode.value === 'voice' && !completed.value) {
      waitingForQuestionAudio.value = true
      speechMessage.value = '면접관의 질문이 끝나면 마이크가 자동으로 켜져요'
    }
    return
  }

  if (!speaking) mouthLevel.value = 0

  // speaking: true -> false 전환 시에만 실행 (초기 상태 false는 제외)
  if (wasSpeaking && activeSpokenQuestionKey === currentQuestionKey()) {
    lastFinishedSpokenQuestionKey = activeSpokenQuestionKey
    if (inputMode.value === 'voice' && !loading.value && !completed.value) {
      scheduleAutomaticMicrophone()
    }
  }
  activeSpokenQuestionKey = ''
}

function handleMouthLevel(level) {
  mouthLevel.value = Number.isFinite(level)
    ? Math.min(1, Math.max(0, level))
    : 0
}

const AVATAR_STORAGE_KEY = 'interview_ai_avatar_v1'

function getInterviewIdentity() {
  const firstQuestion = history.value.length
    ? history.value[0].question
    : currentQuestion.value

  return JSON.stringify({
    company: props.company,
    position: props.position,
    personality: props.personality,
    firstQuestion
  })
}

function restoreSelectedInterviewer() {
  try {
    const raw = appLocalStorage().getItem(AVATAR_STORAGE_KEY)
    if (!raw) return null

    const saved = JSON.parse(raw)
    if (saved.identity !== getInterviewIdentity()) return null

    return INTERVIEWERS.find(item =>
      item.id === saved.interviewerId &&
      item.gender === voiceGender.value
    ) || null
  } catch (error) {
    console.warn('면접관 복원 오류:', error)
    return null
  }
}

function persistSelectedInterviewer(interviewer) {
  if (!interviewer) return
  try {
    appLocalStorage().setItem(AVATAR_STORAGE_KEY, JSON.stringify({
      version: 1,
      identity: getInterviewIdentity(),
      interviewerId: interviewer.id
    }))
  } catch (error) {
    console.warn('면접관 저장 오류:', error)
  }
}

function initializeInterviewer() {
  if (selectedInterviewer.value) return
  const interviewer = restoreSelectedInterviewer() ||
    getRandomInterviewer(voiceGender.value)
  if (!interviewer) return

  selectedInterviewer.value = {
    ...interviewer,
    subtitle: props.personality
  }
  persistSelectedInterviewer(interviewer)
}

// =====================================
// 3. 진행 상태 / 자동 저장
// =====================================
const progressPercent = computed(() => Math.round(
  Math.min(questionNumber.value / props.totalQuestions, 1) * 100
))

const answerLength = computed(() => answer.value.length)

function persistInterview() {
  const settings = {
    company: props.company,
    position: props.position,
    personality: props.personality
  }

  const room = {
    question: currentQuestion.value,
    stage: currentStage.value,
    questionNumber: questionNumber.value,
    totalQuestions: props.totalQuestions,
    history: history.value.map(item => ({
      number: item.number,
      stage: item.stage,
      question: item.question,
      answer: item.answer
    })),
    answer: answer.value,
    completed: completed.value,
    closingMessage: closingMessage.value,
    voiceGender: voiceGender.value
  }

  storageAvailable.value = Boolean(saveInterviewDraft(settings, room))
}

watch([
  currentQuestion,
  currentStage,
  questionNumber,
  history,
  answer,
  completed,
  closingMessage,
  voiceGender
], persistInterview, { deep: true })

function restoreInterview() {
  const draft = loadInterviewDraft()
  if (!draft?.settings || !draft?.room) return

  const { settings, room } = draft
  const sameSettings =
    settings.company === props.company &&
    settings.position === props.position &&
    settings.personality === props.personality

  if (!sameSettings) return

  // 이전 버전과 동일한 유효성 검사
  if (
    room.question !== props.question ||
    !Number.isInteger(room.questionNumber) ||
    room.questionNumber < 1 ||
    room.questionNumber > props.totalQuestions ||
    room.totalQuestions !== props.totalQuestions
  ) return

  const savedHistory = Array.isArray(room.history) ? room.history : []
  const validHistory = savedHistory.every((item, index) =>
    item &&
    item.number === index + 1 &&
    typeof item.question === 'string' &&
    !!item.question.trim() &&
    typeof item.answer === 'string' &&
    !!item.answer.trim() &&
    typeof item.stage === 'string'
  )

  const expectedCount = room.completed
    ? props.totalQuestions
    : room.questionNumber - 1

  if (!validHistory || savedHistory.length !== expectedCount) return

  currentQuestion.value = room.question
  currentStage.value = room.stage || '면접 진행'
  questionNumber.value = room.questionNumber
  history.value = savedHistory.map(item => ({
    number: item.number,
    stage: item.stage,
    question: item.question,
    answer: item.answer
  }))

  answer.value = typeof room.answer === 'string'
    ? room.answer.slice(0, 2000)
    : ''

  completed.value = room.completed === true
  closingMessage.value = typeof room.closingMessage === 'string'
    ? room.closingMessage
    : ''

  if (['male', 'female'].includes(room.voiceGender)) {
    voiceGender.value = room.voiceGender
  }

  showFeedback.value = false
  historyOpened.value = false
  inputMode.value = 'keyboard'
  voiceSpeaking.value = false
  mouthLevel.value = 0
}

// =====================================
// 4. 키보드 및 음성 입력
// =====================================
const inputMode = ref('keyboard')
const answerInput = ref(null)
const speechSupported = ref(false)
const isListening = ref(false)
const micStarting = ref(false)
const speechMessage = ref('')
const waitingForQuestionAudio = ref(false)
let recognition = null
let answerBeforeRecording = ''
let speechHasError = false
let autoMicTimer = null
let activeSpokenQuestionKey = ''
let lastFinishedSpokenQuestionKey = ''

function cancelPendingAutoMic() {
  if (autoMicTimer !== null) {
    clearTimeout(autoMicTimer)
    autoMicTimer = null
  }
}

function startMicrophoneRecognition() {
  if (
    !recognition || !speechSupported.value ||
    loading.value || completed.value || showFeedback.value ||
    inputMode.value !== 'voice' || voiceSpeaking.value ||
    isListening.value || micStarting.value
  ) return

  cancelPendingAutoMic()
  waitingForQuestionAudio.value = false
  speechHasError = false
  answerBeforeRecording = answer.value.trim()
  micStarting.value = true
  speechMessage.value = '마이크를 연결하고 있어요'

  try {
    recognition.start()
  } catch (error) {
    micStarting.value = false
    speechMessage.value = '마이크를 자동으로 켜지 못했어요. 버튼을 눌러 다시 시도해 주세요'
    console.warn('마이크 시작 오류:', error)
  }
}

function scheduleAutomaticMicrophone() {
  cancelPendingAutoMic()
  const questionKey = currentQuestionKey()
  waitingForQuestionAudio.value = false
  speechMessage.value = '질문이 끝났어요. 마이크를 켜고 있어요'

  // 면접관 음성의 마지막 부분이 마이크에 들어가는 현상 방지
  autoMicTimer = setTimeout(() => {
    autoMicTimer = null
    if (questionKey !== currentQuestionKey()) return
    startMicrophoneRecognition()
  }, 350)
}

// 다음 질문으로 넘어가면 음성 모드 선택은 유지하되 실제 녹음은 대기합니다.
watch([currentQuestion, questionNumber], () => {
  cancelPendingAutoMic()
  if (inputMode.value === 'voice' && !completed.value) {
    waitingForQuestionAudio.value = true
    speechMessage.value = '새 질문이 끝나면 마이크가 자동으로 켜져요'
  }
})

// ===== 데모 모드: 샘플 답변 자동 입력과 "남은 질문 자동 진행" =====
// 일반 모드에서는 아래 코드가 아무 일도 하지 않습니다.
const demo = isDemoMode()
const demoScenario = ref(null)
const demoAutoAdvancing = ref(false)
let demoAnswerFor = () => ''

if (demo) {
  import(/* webpackChunkName: "demo" */ '../demo/demoData.js').then(async module => {
    demoAnswerFor = module.demoAnswerFor
    demoScenario.value = await module.loadDemoScenario()
  })
}

// 질문이 바뀔 때마다 그 질문의 샘플 답변을 채웁니다. (입력 칸은 읽기 전용)
watch([questionNumber, completed, demoScenario], () => {
  if (!demo || completed.value || !demoScenario.value) return
  answer.value = demoAnswerFor(demoScenario.value, questionNumber.value)
}, { immediate: true })

// 남은 질문을 같은 제출 경로(submitAnswer)로 차례대로 보냅니다.
async function demoAutoAdvance() {
  if (!demo || demoAutoAdvancing.value || loading.value) return
  demoAutoAdvancing.value = true
  try {
    while (!completed.value) {
      const before = questionNumber.value
      answer.value = demoAnswerFor(demoScenario.value, before)
      if (!answer.value) break
      await submitAnswer()
      if (errorMessage.value || (!completed.value && questionNumber.value === before)) break
    }
  } finally {
    demoAutoAdvancing.value = false
  }
}

onMounted(() => {
  restoreInterview()
  // 임시 저장된 면접을 복구한 뒤 첫 질문을 포함해 추적 ID를 고정합니다.
  expressionSessionId.value = getInterviewIdentity()
  if (!voiceGender.value) {
    voiceGender.value = Math.random() < 0.5 ? 'male' : 'female'
  }
  initializeInterviewer()
  persistInterview()

  // 화면이 홈 레이아웃 안에 겹쳐 보이지 않도록 별도 루트로 이동
  document.body.classList.add('interview-page-active')
  // 설정 화면에서 스크롤한 위치가 남지 않도록 면접실은 맨 위에서 시작합니다.
  window.scrollTo(0, 0)
  nextTick(() => {
    const root = interviewRootRef.value
    if (!root) return
    voiceSubtitleObserver = new MutationObserver(hideVoiceStyleSubtitle)
    voiceSubtitleObserver.observe(root, { childList: true, subtree: true, characterData: true })
    hideVoiceStyleSubtitle()
  })
  window.addEventListener('keydown', handleHistoryEscape)

  const SpeechRecognition = window.SpeechRecognition ||
    window.webkitSpeechRecognition
  if (!SpeechRecognition) return

  speechSupported.value = true
  recognition = new SpeechRecognition()
  recognition.lang = 'ko-KR'
  recognition.continuous = true
  recognition.interimResults = true
  recognition.maxAlternatives = 1

  recognition.onstart = () => {
    if (
      inputMode.value !== 'voice' || voiceSpeaking.value ||
      loading.value || completed.value || showFeedback.value
    ) {
      recognition.abort()
      micStarting.value = false
      return
    }
    micStarting.value = false
    isListening.value = true
    waitingForQuestionAudio.value = false
    speechHasError = false
    speechMessage.value = '음성을 인식하고 있어요. 답변을 마치면 마이크 종료하기를 눌러 주세요'
  }

  recognition.onresult = event => {
    if (inputMode.value !== 'voice') return
    const transcripts = []
    for (let i = 0; i < event.results.length; i++) {
      const text = event.results[i][0]?.transcript?.trim()
      if (text) transcripts.push(text)
    }

    const combined = [answerBeforeRecording, transcripts.join(' ')]
      .filter(Boolean).join(' ')
    answer.value = combined.slice(0, 2000)
    errorMessage.value = ''

    if (combined.length >= 2000) {
      speechMessage.value = '답변이 2,000자에 도달했어요'
      recognition.stop()
    }
  }

  recognition.onerror = event => {
    if (event.error === 'aborted') return
    speechHasError = true
    micStarting.value = false
    speechMessage.value = SPEECH_ERROR_MESSAGES[event.error] ||
      SPEECH_ERROR_FALLBACK
  }

  recognition.onend = () => {
    isListening.value = false
    micStarting.value = false
    if (inputMode.value === 'voice' && !speechHasError) {
      speechMessage.value = voiceSpeaking.value
        ? '질문이 끝나면 마이크가 자동으로 켜져요'
        : '음성 입력이 끝났어요. 답변을 확인하고 제출해 주세요'
    }
  }
})

async function selectKeyboard() {
  if (loading.value || completed.value) return
  cancelPendingAutoMic()
  waitingForQuestionAudio.value = false
  inputMode.value = 'keyboard'
  if (recognition && (isListening.value || micStarting.value)) {
    recognition.abort()
  }
  isListening.value = false
  micStarting.value = false
  speechMessage.value = ''
  await nextTick()
  answerInput.value?.focus()
}

function selectMicrophone() {
  if (!speechSupported.value || loading.value || completed.value) return

  // 마이크 버튼은 '음성 입력 모드'를 선택하는 버튼입니다.
  // 면접관이 말하는 동안에는 재생을 중지하거나 녹음을 시작하지 않습니다.
  if (isListening.value) {
    recognition.stop()
    speechMessage.value = '음성 입력을 종료하고 있어요'
    return
  }
  if (micStarting.value) {
    recognition.abort()
    micStarting.value = false
    speechMessage.value = '마이크 시작을 취소했어요. 다시 누르면 시작해요'
    return
  }

  const wasVoiceMode = inputMode.value === 'voice'
  inputMode.value = 'voice'
  speechHasError = false

  if (voiceSpeaking.value) {
    waitingForQuestionAudio.value = true
    speechMessage.value = '면접관의 질문이 끝나면 마이크가 자동으로 켜져요'
    return
  }

  if (lastFinishedSpokenQuestionKey === currentQuestionKey()) {
    // 이번 질문 음성이 이미 끝난 상태에서 선택했다면 바로 녹음
    startMicrophoneRecognition()
    return
  }

  if (wasVoiceMode) {
    // 음성 재생이 없거나 자동 시작이 막힌 브라우저용 수동 대체 경로
    startMicrophoneRecognition()
    return
  }

  // 아직 질문 음성이 시작되지 않았을 수도 있으므로 대기 상태로 전환
  waitingForQuestionAudio.value = true
  speechMessage.value = '질문이 끝나면 자동으로 켜져요. 음성이 재생되지 않으면 버튼을 다시 눌러 주세요'
}

// =====================================
// 5. 질문 제출
// =====================================
function getRecentHistory() {
  return history.value.slice(-8).map(item => ({
    question: item.question,
    answer: item.answer
  }))
}

function saveCurrentAnswer(userAnswer) {
  history.value.push({
    number: questionNumber.value,
    stage: currentStage.value,
    question: currentQuestion.value,
    answer: userAnswer
  })
}

async function submitAnswer() {
  if (
    loading.value || completed.value ||
    isListening.value || micStarting.value
  ) return

  const userAnswer = answer.value.trim()
  if (!userAnswer) {
    errorMessage.value = '답변을 입력해 주세요'
    return
  }

  cancelPendingAutoMic()
  waitingForQuestionAudio.value = false
  voicePlayer.value?.stop()
  voiceSpeaking.value = false
  mouthLevel.value = 0
  loading.value = true
  errorMessage.value = ''

  try {
    const result = await requestAPI('/api/interview/followup', {
      company: props.company,
      position: props.position,
      personality: props.personality,
      // 자기소개서 문항과 답변을 바탕으로 다음 면접 질문을 생성합니다.
      ...(props.resumeContext ? { resumeContext: props.resumeContext } : {}),
      // 확정한 채용공고 역량 (공고 원문은 보내지 않음). 서버는 공고 반영 단계에서만 씁니다.
      ...(props.jobInfo?.context ? { jobContext: props.jobInfo.context } : {}),
      questionNumber: questionNumber.value,
      history: getRecentHistory(),
      question: currentQuestion.value,
      answer: userAnswer
    })

    if (result.completed === true) {
      if (!result.closingMessage?.trim()) {
        throw new Error('마무리 인사를 만들지 못했어요. 다시 시도해 주세요')
      }
      saveCurrentAnswer(userAnswer)
      closingMessage.value = result.closingMessage
      currentStage.value = '면접 종료'
      completed.value = true
      answer.value = ''
      speechMessage.value = ''
      persistInterview()
      return
    }

    if (
      typeof result.followupQuestion !== 'string' ||
      !result.followupQuestion.trim()
    ) throw new Error('다음 질문을 만들지 못했어요. 다시 시도해 주세요')

    if (
      !Number.isInteger(result.questionNumber) ||
      result.questionNumber !== questionNumber.value + 1
    ) throw new Error('질문 순서가 맞지 않아요. 다시 시도해 주세요')

    saveCurrentAnswer(userAnswer)
    if (props.jobInfo && Object.prototype.hasOwnProperty.call(result, 'basis')) {
      const basis = result.basis && typeof result.basis === 'object' ? result.basis : null
      jobBases.value = { ...jobBases.value, [String(result.questionNumber)]: basis }
      saveJobBasis({ company: props.company, position: props.position, personality: props.personality }, history.value[0]?.question, result.questionNumber, basis)
    }
    currentQuestion.value = result.followupQuestion.trim()
    currentStage.value = result.stage || '면접 진행'
    questionNumber.value = result.questionNumber
    answer.value = ''
    speechMessage.value = ''
    persistInterview()
  } catch (error) {
    console.error('면접 진행 오류:', error)
    errorMessage.value = error.message || 'AI 요청에 실패했어요. 잠시 후 다시 시도해 주세요'
  } finally {
    loading.value = false
  }
}

// =====================================
// 6. 한 화면 전용: 기록 팝업 / 결과 이동
// =====================================
function handleHistoryEscape(event) {
  if (event.key === 'Escape') historyOpened.value = false
}

function openFeedback() {
  if (!completed.value) return
  cancelPendingAutoMic()
  waitingForQuestionAudio.value = false
  voicePlayer.value?.stop()
  voiceSpeaking.value = false
  mouthLevel.value = 0
  if (recognition && (isListening.value || micStarting.value)) {
    recognition.abort()
  }
  isListening.value = false
  micStarting.value = false
  historyOpened.value = false
  persistInterview()
  showFeedback.value = true
}

function backToClosing() {
  showFeedback.value = false
  voiceSpeaking.value = false
  mouthLevel.value = 0
}


// ===== 화면 표시 보조 (진행 로직은 그대로) =====
// 음성 인식 오류 안내: 원인 + 해결 방법
const SPEECH_ERROR_MESSAGES = {
  'not-allowed': '마이크 권한이 거부됐어요. 주소창에서 마이크를 허용하거나 키보드로 답변해 주세요',
  'service-not-allowed': '음성 인식을 사용할 수 없어요. 키보드로 답변해 주세요',
  'no-speech': '음성이 감지되지 않았어요. 마이크를 다시 켜고 말해 주세요',
  'audio-capture': '마이크를 찾을 수 없어요. 연결을 확인하거나 키보드로 답변해 주세요',
  'network': '음성 인식 서비스에 연결하지 못했어요. 네트워크를 확인하거나 키보드로 답변해 주세요'
}
const SPEECH_ERROR_FALLBACK = '음성 인식 중 오류가 발생했어요. 키보드로 답변해 주세요'
const SPEECH_ERROR_SET = new Set([...Object.values(SPEECH_ERROR_MESSAGES), SPEECH_ERROR_FALLBACK])
const speechMessageTone = computed(() =>
  SPEECH_ERROR_SET.has(speechMessage.value) || speechMessage.value.startsWith('마이크를 자동으로 켜지 못했어요')
    ? 'error'
    : 'info'
)

// 진행 상태 배지
const roomStatus = computed(() => {
  if (completed.value) return { label: '면접 완료', tone: 'neutral' }
  if (voiceSpeaking.value) return { label: '질문하는 중', tone: 'speaking' }
  if (loading.value) return { label: demo ? '다음 샘플 질문 준비 중' : '답변 분석 중', tone: 'analyzing' }
  return { label: '답변 대기', tone: 'waiting' }
})

// 진행 중인 면접에서 나갈 때 확인 (확인 후 동작은 기존 goBack 그대로)
const leaveDialogOpen = ref(false)
const leaveDescription = computed(() => props.resumeContext
  ? '지금까지의 진행 상황은 저장돼요.'
  : "지금까지의 진행 상황은 저장돼요. 설정 화면의 '면접 이어하기'로 계속할 수 있어요.")

function requestLeave() {
  if (loading.value) return
  if (completed.value) {
    goBack()
    return
  }
  leaveDialogOpen.value = true
}

function confirmLeave() {
  leaveDialogOpen.value = false
  goBack()
}

function goBack() {
  if (loading.value) return
  cancelPendingAutoMic()
  waitingForQuestionAudio.value = false
  voicePlayer.value?.stop()
  voiceSpeaking.value = false
  mouthLevel.value = 0
  if (recognition) recognition.abort()
  historyOpened.value = false
  persistInterview()
  emit('back')
}

// 결과 리포트에서 "자소서 보완하러 가기": goBack()과 같은 정리(저장, 음성·마이크 중지) 후 이동
function openResumeFromReport() {
  if (loading.value) return
  cancelPendingAutoMic()
  waitingForQuestionAudio.value = false
  voicePlayer.value?.stop()
  voiceSpeaking.value = false
  mouthLevel.value = 0
  if (recognition) recognition.abort()
  historyOpened.value = false
  persistInterview()
  emit('open-resume')
}

onBeforeUnmount(() => {
  cancelPendingAutoMic()
  voiceSubtitleObserver?.disconnect()
  voiceSubtitleObserver = null
  document.body.classList.remove('interview-page-active')
  window.removeEventListener('keydown', handleHistoryEscape)
  voicePlayer.value?.stop()
  persistInterview()
  if (recognition) {
    recognition.onstart = null
    recognition.onresult = null
    recognition.onerror = null
    recognition.onend = null
    recognition.abort()
    recognition = null
  }
})
</script>

<template>
  <Teleport to="body">
    <div ref="interviewRootRef" class="interview-independent-root">
  <InterviewResultView
    v-if="showFeedback"
    :company="company"
    :position="position"
    :personality="personality"
    :history="history"
    :job-info="jobInfo ? { context: jobInfo.context, bases: jobBases } : null"
    :expression-summary="expressionSummary"
    :expression-session-id="expressionSessionId"
    @back="backToClosing"
    @home="goBack"
    @open-resume="openResumeFromReport"
  />

  <main v-if="!showFeedback" class="interview-page">
    <AppDemoBanner v-if="demo" current="interview" compact class="demo-room-banner" />
    <!-- 페이지를 스크롤하지 않는 고정 헤더 -->
    <header class="session-header">
      <div class="header-title">
        <h1>AI 면접실</h1>
      </div>

      <div class="header-details">
        <div class="header-settings">
          <span :title="company">{{ company }}</span>
          <span class="separator">/</span>
          <span :title="position">{{ position }}</span>
        </div>
        <div class="header-progress">
          <span>{{ completed ? '면접 완료' : currentStage }}</span>
          <div
            class="progress-track"
            role="progressbar"
            :aria-valuenow="questionNumber"
            :aria-valuemin="0"
            :aria-valuemax="totalQuestions"
            aria-label="면접 진행률"
          >
            <div class="progress-fill" :style="{ width: progressPercent + '%' }"></div>
          </div>
          <strong>{{ questionNumber }} / {{ totalQuestions }}</strong>
        </div>
      </div>

      <button type="button" class="top-back" :disabled="loading" @click="requestLeave">
        ← 설정으로
      </button>
    </header>

    <!-- 왼쪽: 실시간 영상 / 오른쪽: 질문·음성·답변 -->
    <div class="session-workspace">
      <section class="interview-stage" aria-label="실시간 면접 영상">
        <div class="avatar-viewport">
          <div class="avatar-scaler">
            <InterviewerAvatar
              v-if="selectedInterviewer"
              :interviewer="selectedInterviewer"
              :speaking="voiceSpeaking"
              :mouth-level="mouthLevel"
            />
            <div v-else class="avatar-note">AI 면접관을 준비하고 있어요</div>
          </div>
        </div>

        <!-- 기존 UserCamera 비디오를 약 1.7fps로 참조합니다. -->
        <FaceExpressionMonitor
          v-if="expressionSessionId && !completed"
          :host-element="interviewRootRef"
          :session-id="expressionSessionId"
          @summary="expressionSummary = $event"
        />

        <button
          type="button"
          class="history-trigger"
          :disabled="history.length === 0"
          @click="historyOpened = true"
        >
          <span>면접 진행 기록</span>
          <strong>{{ history.length }}개 보기 ↗</strong>
        </button>
        <p v-if="!storageAvailable" class="storage-warning">면접 기록을 자동 저장하지 못했어요.</p>
      </section>

      <div class="conversation-workspace">
        <!-- 현재 질문 -->
        <section v-if="!completed" class="question-panel">
          <div class="panel-head">
            <p class="question-meta">
              <strong>질문 {{ String(questionNumber).padStart(2, '0') }}</strong>
              <span>{{ currentStage }}</span>
            </p>
            <span :class="['status-badge', roomStatus.tone]" role="status" aria-live="polite">
              <span v-if="roomStatus.tone === 'analyzing'" class="status-spinner" aria-hidden="true"></span>
              <span v-else class="status-dot" aria-hidden="true"></span>
              {{ roomStatus.label }}
            </span>
          </div>
          <div class="question-copy" aria-live="polite">
            <p>{{ currentQuestion }}</p>
            <p v-if="currentBasis" class="question-basis">
              <template v-if="currentBasis.value?.source === 'posting'"><span class="basis-label">공고 근거</span>{{ currentBasis.value.competencyName }} · “{{ currentBasis.value.text }}”</template>
              <template v-else-if="currentBasis.value?.source === 'user'"><span class="basis-label">직접 입력한 역량 기준</span>{{ currentBasis.value.competencyName }}</template>
              <template v-else>이 질문의 공고 근거는 확인하지 못했어요.</template>
            </p>
          </div>
        </section>

        <!-- 면접 완료 후 인사 -->
        <section v-else class="closing-panel">
          <h2>면접이 끝났어요</h2>
          <p class="closing-intro">총 {{ history.length }}개 질문에 답했어요.</p>
          <div class="closing-copy">{{ closingMessage }}</div>
          <AppButton size="lg" block justify="between" class="feedback-open" @click="openFeedback">
            AI 종합 피드백 보기
            <template #trailing>↗</template>
          </AppButton>
        </section>

        <!-- 기존 VOICE READY 제어판을 질문 바로 아래에 유지 -->
        <section class="voice-section" aria-label="AI 면접관 음성 재생">
          <AppNotice v-if="demo" tone="info" class="demo-voice-note">
            데모에서는 면접관 음성을 재생하지 않아요. 질문은 위에 글로 보여 드려요.
          </AppNotice>
          <InterviewerVoice
            v-else-if="voiceGender"
            ref="voicePlayer"
            :text="interviewerSpeech"
            :voice-gender="voiceGender"
            :personality="personality"
            :is-closing="completed"
            @speaking-change="handleSpeakingChange"
            @mouth-level="handleMouthLevel"
          />
        </section>

        <!-- 입력창과 마이크를 화면 내 고정 -->
        <section v-if="!completed" class="answer-panel">
          <div class="panel-head answer-heading">
            <div>
              <h2>나의 답변</h2>
            </div>
            <span class="sub-label">{{ answerLength.toLocaleString('ko-KR') }} / 2,000자</span>
          </div>

          <AppNotice v-if="demo" tone="info" class="demo-answer-note">
            데모에서는 가상의 지원자 A가 준비한 샘플 답변으로 진행돼요. 카메라·마이크는 쓰지 않아요.
          </AppNotice>
          <div v-if="!demo" class="input-methods">
            <button
              type="button"
              class="method-button"
              :class="{ selected: inputMode === 'keyboard' }"
              :disabled="loading"
              :aria-pressed="inputMode === 'keyboard'"
              @click="selectKeyboard"
            >
              ⌨ 키보드로 답변하기
            </button>
            <button
              type="button"
              class="method-button"
              :class="{ selected: inputMode === 'voice', listening: isListening }"
              :disabled="!speechSupported || loading"
              :aria-pressed="inputMode === 'voice'"
              @click="selectMicrophone"
            >
              {{ isListening ? '● 마이크 종료하기' : micStarting ? '마이크 연결 중' : inputMode === 'voice' && waitingForQuestionAudio ? '◉ 질문 후 자동 켜짐' : inputMode === 'voice' ? '♩ 마이크 다시 켜기' : '♩ 마이크로 답변하기' }}
            </button>
          </div>

          <div v-if="!demo" class="speech-slot">
            <AppNotice v-if="inputMode === 'voice' && speechMessage" :tone="speechMessageTone" class="speech-status">
              {{ speechMessage }}
            </AppNotice>
            <AppNotice v-else-if="!speechSupported" tone="info" class="speech-status">
              이 브라우저는 음성 인식을 지원하지 않아요. 키보드로 답변해 주세요.
            </AppNotice>
          </div>

          <form class="answer-form" @submit.prevent="submitAnswer">
            <textarea
              id="interview-answer"
              ref="answerInput"
              v-model="answer"
              maxlength="2000"
              :disabled="loading"
              :readonly="inputMode === 'voice' || demo"
              :placeholder="inputMode === 'keyboard' ? '답변을 입력해 주세요' : '말하면 여기에 답변이 입력돼요'"
              aria-label="면접 답변"
              @input="errorMessage = ''"
            ></textarea>
            <div class="answer-actions">
              <span>{{ isListening ? '음성 인식 중' : inputMode === 'voice' && waitingForQuestionAudio ? '질문 종료 대기' : '답변 준비' }}</span>
              <AppButton
                type="submit"
                size="sm"
                :loading="loading"
                :disabled="isListening || micStarting || !answer.trim()"
              >
                {{ loading ? '다음 질문 준비 중' : demo ? (questionNumber === totalQuestions ? '마지막 샘플 답변 제출' : '샘플 답변 제출') : questionNumber === totalQuestions ? '마지막 답변 제출' : '답변 제출 및 다음 질문' }}
                <template #trailing>↗</template>
              </AppButton>
            </div>
            <div v-if="demo" class="demo-auto">
              <AppButton variant="secondary" size="sm" :disabled="loading || demoAutoAdvancing" @click="demoAutoAdvance">
                {{ demoAutoAdvancing ? '자동 진행 중' : '남은 질문 자동 진행 (데모 전용)' }}
              </AppButton>
            </div>
            <AppNotice v-if="errorMessage" tone="error" class="answer-error">
              {{ errorMessage }}<template v-if="answer.trim()"> 작성한 답변은 그대로 있어요. 다시 제출해 주세요.</template>
            </AppNotice>
          </form>
        </section>
      </div>
    </div>

    <!-- 기록은 필요할 때 버튼으로 여는 별도 창: 면접 화면 이동 불필요 -->
    <div v-if="historyOpened" class="history-overlay" @click.self="historyOpened = false">
      <section class="history-dialog" role="dialog" aria-modal="true" aria-label="면접 진행 기록">
        <div class="history-dialog-head">
          <div>
            <h2>면접 진행 기록 <small>{{ history.length }}개</small></h2>
          </div>
          <button type="button" class="history-close" aria-label="닫기" @click="historyOpened = false">✕</button>
        </div>
        <div class="history-list">
          <article v-for="item in history" :key="item.number" class="history-item">
            <div class="history-number">질문 {{ String(item.number).padStart(2, '0') }} · {{ item.stage }}</div>
            <strong>{{ item.question }}</strong>
            <p>{{ item.answer }}</p>
          </article>
        </div>
      </section>
    </div>
  </main>
      <AppConfirmDialog
        :open="leaveDialogOpen"
        id-prefix="leave-interview"
        title="면접을 잠시 멈추고 설정 화면으로 갈까요?"
        :description="leaveDescription"
        primary-label="계속 면접하기"
        secondary-label="설정으로 이동"
        @cancel="leaveDialogOpen = false"
        @confirm="confirmLeave"
      />
    </div>
  </Teleport>
</template>

<style scoped>
/* 데모 모드 표시 (데모 모드에서만 렌더링) */
.demo-room-banner { flex: 0 0 auto; margin: -10px -24px var(--space-2); width: auto; }
.demo-voice-note { padding: var(--space-2) var(--space-1); }
.demo-answer-note { margin-bottom: var(--space-2); }
.demo-auto { display: flex; justify-content: flex-end; margin-top: var(--space-2); }
@media (max-height: 780px) and (min-width: 821px) {
  .demo-room-banner { margin: -7px -14px var(--space-1); }
}
@media (max-width: 820px) {
  .demo-room-banner { margin: -15px -15px var(--space-3); }
}

/* 부모 홈 페이지의 transform / 레이아웃과 분리되는 전용 화면 */
.interview-independent-root {
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  isolation: isolate;
  box-sizing: border-box;
  width: 100vw;
  height: 100vh;
  height: 100dvh;
  background: var(--color-surface-muted);
}

.interview-page {
  position: relative;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: 100%;
  max-width: 1200px;
  height: 100%;
  margin: 0 auto;
  padding: 10px 24px 14px;
  background: var(--color-surface-muted);
  color: var(--color-text);
  overflow: hidden;
}

.session-header {
  display: grid;
  grid-template-columns: minmax(140px, 190px) minmax(0, 1fr) auto;
  align-items: center;
  gap: 24px;
  flex: 0 0 auto;
  min-height: 58px;
  padding-bottom: 8px;
}


.header-title h1 {
  margin: 7px 0 0;
  font-size: var(--fs-3xl);
  letter-spacing: -1px;
}

.header-details { min-width: 0; }
.header-settings {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 10px;
  color: var(--color-text-secondary);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
}
.header-settings span:not(.separator) {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.separator { color: var(--color-text-on-dark-muted); }
.header-progress { display: flex; align-items: center; gap: 14px; font-size: var(--fs-xs); color: var(--color-text-muted); }
.header-progress > span { min-width: 65px; white-space: nowrap; }
.header-progress strong { color: var(--color-text); font-size: var(--fs-sm); white-space: nowrap; }
.progress-track { height: 5px; flex: 1; min-width: 70px; border-radius: var(--radius-lg); background: var(--color-border-strong); overflow: hidden; }
.progress-fill { height: 100%; background: var(--color-surface-dark); transition: width .25s ease; }
.top-back:focus-visible, .history-trigger:focus-visible, .method-button:focus-visible, .history-close:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.top-back { padding: 12px 16px; border: 1px solid var(--color-border-strong); border-radius: var(--radius-md); background: var(--color-surface); color: var(--color-text-secondary); font-size: var(--fs-sm); font-weight: var(--fw-semibold); cursor: pointer; }
.top-back:disabled { opacity: .4; cursor: not-allowed; }

/* 영상과 문답을 한눈에 볼 수 있는 2열 레이아웃 */
.session-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(510px, 1.05fr);
  gap: 18px;
  flex: 1 1 auto;
  min-height: 0;
}

.interview-stage {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-height: 0;
  padding: 15px;
  border: 1px solid var(--color-border-emphasis);
  border-radius: var(--radius-lg);
  background: var(--color-surface-dark);
  color: var(--color-text-on-dark);
  overflow: hidden;
}
.avatar-viewport { display: flex; align-items: center; justify-content: center; flex: 1 1 auto; min-height: 0; overflow: hidden; }
/* 기존 아바타/웹캠 크기를 직접 바꾸지 않고 화면 안에서만 축소 */
.avatar-scaler { width: 120%; zoom: .83; }
.avatar-note { padding: 24px; text-align: center; color: var(--color-text-on-dark-muted); }
.interview-stage :deep(.avatar-identity) { display: none !important; }
.interview-stage :deep(.user-camera-panel) { color: var(--color-text-on-dark); }
.interview-stage :deep(.avatar-status) { color: var(--color-text-on-dark-muted); }
.history-trigger { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; min-height: 42px; padding: 11px 14px; background: var(--color-surface-dark); color: var(--color-text-on-dark-muted); border: 1px solid var(--color-border-dark); border-radius: var(--radius-md); cursor: pointer; font-size: var(--fs-sm); }
.history-trigger:hover:not(:disabled) { background: var(--color-surface-dark-raised); }
.history-trigger:disabled { opacity: .55; cursor: default; }
.storage-warning { color: var(--color-error-on-dark); font-size: var(--fs-xs); margin: 6px 0 0; }

/* 오른쪽 질문 카드 상단을 왼쪽 검은 면접 세션 상단과 정확히 맞춤 */
.conversation-workspace { display: flex; flex-direction: column; justify-content: flex-start; align-self: stretch; gap: 8px; min-width: 0; min-height: 0; margin: 0; padding: 0; overflow: hidden; }
.conversation-workspace > .question-panel { margin: 0 !important; }
.question-panel, .answer-panel, .closing-panel { border: 1px solid var(--color-border-strong); background: var(--color-surface); border-radius: var(--radius-lg); min-width: 0; }
/* 질문이 한두 줄만 보이던 문제를 해결: 질문 카드의 세로 영역 확대 */
.question-panel { box-sizing: border-box; display: flex; flex-direction: column; flex: 0 0 clamp(185px, 23vh, 230px); min-height: 0; padding: 16px 18px 12px; }
.panel-head { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); flex: 0 0 auto; }
/* 질문 번호·단계 */
.question-meta { display: flex; align-items: baseline; gap: var(--space-2); min-width: 0; margin: 0; color: var(--color-text-muted); font-size: var(--fs-xs); }
.question-meta strong { color: var(--color-text); font-size: var(--fs-sm); white-space: nowrap; }
.question-meta span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
/* 진행 상태 배지: 질문 중 / 답변 분석 중 / 답변 대기 / 면접 완료 */
.status-badge { display: inline-flex; align-items: center; gap: var(--space-2); flex-shrink: 0; padding: var(--space-1) var(--space-3); border-radius: var(--radius-pill); font-size: var(--fs-xs); font-weight: var(--fw-bold); line-height: 1.6; white-space: nowrap; }
.status-badge.speaking { background: var(--color-brand-subtle); color: var(--color-brand-hover); }
.status-badge.analyzing { background: var(--color-warning-subtle); color: var(--color-warning); }
.status-badge.waiting { background: var(--color-success-subtle); color: var(--color-success); }
.status-badge.neutral { background: var(--color-surface-muted); color: var(--color-text-secondary); }
.status-dot { width: 7px; height: 7px; border-radius: var(--radius-circle); background: currentColor; }
.status-badge.speaking .status-dot { animation: status-pulse 1.2s ease-in-out infinite; }
.status-spinner { width: 11px; height: 11px; border: 2px solid currentColor; border-right-color: transparent; border-radius: var(--radius-circle); animation: status-spin .8s linear infinite; }
@keyframes status-pulse { 50% { opacity: .35; } }
@keyframes status-spin { to { transform: rotate(360deg); } }
.sub-label { color: var(--color-text-muted); font-size: var(--fs-xs); white-space: nowrap; }
/* 긴 질문은 카드 내부에서만 스크롤; 제출 버튼은 아래에서 항상 유지 */
.question-copy { flex: 1 1 auto; min-height: 0; overflow-y: auto; margin-top: var(--space-3); padding-right: 4px; }
.question-copy .question-basis { margin-top: var(--space-2); color: var(--color-text-secondary); font-size: var(--fs-sm); font-weight: var(--fw-regular); line-height: 1.7; word-break: keep-all; }
.question-copy .basis-label { margin-right: var(--space-2); color: var(--color-brand-hover); font-weight: var(--fw-bold); }
.question-copy p { margin: 0; color: var(--color-text); font-size: var(--fs-fluid-question); font-weight: var(--fw-semibold); line-height: 1.65; white-space: pre-wrap; overflow-wrap: anywhere; }
.question-status { flex: 0 0 auto; margin: 5px 0 0; color: var(--color-text-muted); font-size: var(--fs-2xs); }
.voice-section { flex: 0 0 auto; min-height: 0; }
/* 음성 제어 패널 높이를 압축하되 기능은 그대로 둠 */
.voice-section :deep(.voice-panel) { margin: 0 !important; padding: 12px 18px !important; }
.voice-section :deep(.voice-panel button) { min-height: 32px; padding-top: 7px; padding-bottom: 7px; }
/* 목소리 스타일·성격 설명은 UI에서만 숨김. 음성 생성 프롬프트는 유지 */
.voice-section :deep(.voice-panel h3 + p),
.voice-section :deep(.voice-panel h4 + p),
.voice-section :deep(.voice-panel .voice-description),
.voice-section :deep(.voice-panel .voice-subtitle),
.voice-section :deep(.voice-panel .voice-meta),
.voice-section :deep(.voice-panel .voice-character) { display: none !important; }
.answer-panel { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; overflow: hidden; padding: 12px 18px 12px; }
.answer-heading { margin-bottom: 7px; }
.answer-heading h2 { margin: 4px 0 0; font-size: var(--fs-xl); }
.input-methods { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; flex: 0 0 auto; }
.method-button { min-width: 0; min-height: 34px; padding: 7px 8px; background: var(--color-surface); border: 1px solid var(--color-border-strong); border-radius: var(--radius-md); color: var(--color-text-secondary); font-size: var(--fs-xs); font-weight: var(--fw-semibold); cursor: pointer; }
.method-button.selected, .method-button.listening { background: var(--color-surface-dark); color: var(--color-text-on-dark); border-color: var(--color-border-emphasis); }
.method-button:disabled { opacity: .45; cursor: not-allowed; }
/* 마이크 클릭 전후에도 같은 높이 사용: 제출 버튼 위치 유지 */
/* 음성 안내: 해결 방법까지 읽히도록 줄바꿈 허용 (최소 높이는 유지) */
.speech-slot { display: flex; align-items: center; flex: 0 0 auto; min-height: 21px; margin-top: 3px; }
.speech-status { margin: 0; font-size: var(--fs-xs); line-height: 1.5; word-break: keep-all; }
.answer-form { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; margin-top: 5px; }
.answer-form textarea { box-sizing: border-box; flex: 1 1 auto; min-height: 45px; width: 100%; resize: none; padding: 12px 14px; border: 1px solid var(--color-border-strong); border-radius: var(--radius-md); background: var(--color-surface-muted);font-size: var(--fs-md); line-height: 1.7; color: var(--color-text); outline: none; }
.answer-form textarea:focus { border-color: var(--color-brand); background: var(--color-surface); box-shadow: var(--focus-ring); }
.answer-form textarea:read-only { background: var(--color-surface-muted); }
.answer-actions { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex: 0 0 auto; margin-top: 6px; }
.answer-actions > span { color: var(--color-text-muted); font-size: var(--fs-xs); }
.answer-error { margin-top: 7px; }

/* 마무리 화면도 별도의 페이지 스크롤 없이 오른쪽 칸에서 확인 */
.closing-panel { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; gap: 13px; padding: 26px; }
.closing-panel h2 { margin: 0; font-size: var(--fs-3xl); }
.closing-intro { margin: 0; color: var(--color-text-muted); font-size: var(--fs-sm); }
.closing-copy { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 18px; background: var(--color-surface-muted); border-radius: var(--radius-md); color: var(--color-text-secondary); font-size: var(--fs-base); line-height: 1.9; white-space: pre-wrap; }
.feedback-open { flex: 0 0 auto; }

/* 기록 팝업: 면접 화면은 그대로 유지 */
.history-overlay { position: fixed; inset: 0; z-index: 1100; display: flex; justify-content: center; align-items: center; padding: 24px; background: rgba(0,0,0,.65); }
.history-dialog { display: flex; flex-direction: column; box-sizing: border-box; width: min(760px, 100%); max-height: min(700px, 88dvh); min-height: 0; padding: 25px; border-radius: var(--radius-xl); background: var(--color-surface); box-shadow: var(--shadow-lg); }
.history-dialog-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex: 0 0 auto; padding-bottom: 15px; border-bottom: 1px solid var(--color-border); }
.history-dialog-head h2 { margin: 9px 0 0; font-size: var(--fs-3xl); }
.history-dialog-head h2 small { color: var(--color-text-muted); font-size: var(--fs-sm); font-weight: var(--fw-regular); }
.history-close { width: 38px; height: 38px; border: 1px solid var(--color-border-strong); border-radius: var(--radius-md); background: var(--color-surface); cursor: pointer; }
.history-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; }
.history-item { padding: 18px 2px; border-bottom: 1px solid var(--color-border); }
.history-number { margin-bottom: 10px; color: var(--color-text-muted); font-size: var(--fs-2xs); font-weight: var(--fw-bold); letter-spacing: 1px; }
.history-item strong { display: block; font-size: var(--fs-base); line-height: 1.7; white-space: pre-wrap; }
.history-item p { margin: 10px 0 0; padding: 13px 15px; border-radius: var(--radius-md); background: var(--color-bg); color: var(--color-text-secondary); font-size: var(--fs-md); line-height: 1.8; white-space: pre-wrap; overflow-wrap: anywhere; }

/* 노트북 화면 높이가 작은 경우 자동 압축 */
@media (max-height: 780px) and (min-width: 821px) {
  .interview-page { padding: 7px 14px 10px; }
  .session-header { min-height: 51px; padding-bottom: 6px; }
  .interview-stage { padding: 11px; }
  .avatar-scaler { zoom: .72; width: 139%; }
  .conversation-workspace { gap: 6px; }
  /* 노트북에서도 질문을 최소 150px 확보 */
  .question-panel { flex-basis: clamp(150px, 23vh, 178px); padding: 11px 15px 9px; }
  .voice-section :deep(.voice-panel) { padding: 9px 13px !important; }
  .answer-panel { padding: 9px 14px; }
}

@media (max-width: 1120px) and (min-width: 821px) {
  .session-workspace { grid-template-columns: minmax(0, 1fr) minmax(430px, 1fr); }
  .avatar-scaler { zoom: .68; width: 147%; }
  .interview-stage { padding: 12px; }
}

/* 작은 휴대폰/태블릿에서는 사용성을 위해 페이지 스크롤을 허용 */
@media (max-width: 820px) {
  .interview-independent-root { position: relative; width: 100%; height: auto; min-height: 100dvh; }
  .interview-page { height: auto; min-height: 100dvh; padding: 15px; overflow: visible; }
  .session-header { grid-template-columns: 1fr auto; gap: 12px; }
  .header-details { grid-column: 1 / -1; grid-row: 2; }
  .session-workspace { display: flex; flex-direction: column; gap: 12px; }
  /* 면접관 사진과 카메라를 나란히 작게 (아바타 컴포넌트의 세로 쌓기를 이 화면에서만 덮어씀) */
  .interview-stage { min-height: 0; gap: var(--space-3); }
  .avatar-viewport { min-height: 0; }
  .interview-stage :deep(.interviewer-avatar-static) { grid-template-columns: repeat(2, minmax(0, 1fr)); justify-items: stretch; gap: var(--space-4); max-width: 560px; }
  .avatar-scaler { zoom: .85; width: 117.6%; }
  .conversation-workspace { overflow: visible; }
  .question-panel { flex-basis: auto; min-height: 130px; }
  .answer-panel { min-height: 330px; overflow: visible; }
  .answer-form textarea { min-height: 165px; }
  .history-overlay { position: fixed; }
}

@media (max-width: 600px) and (min-width: 521px) {
  .avatar-scaler { zoom: .7; width: 142.9%; }
}

@media (max-width: 380px) {
  .avatar-scaler { zoom: .54; width: 185.2%; }
}

@media (max-width: 520px) {
  .header-settings { font-size: var(--fs-2xs); }
  .interview-stage { padding: 12px; }
  .avatar-scaler { zoom: .58; width: 172.4%; }
  .method-button { font-size: var(--fs-2xs); }
  .history-dialog { padding: 16px; }
}

@media (prefers-reduced-motion: reduce) {
  .progress-fill { transition: none; }
  .status-badge .status-dot { animation: none; }
  .status-spinner { animation-duration: 2s; }
}
</style>

<style>
/* 독립 화면 표시 중 기존 홈 헤더/푸터를 숨김 */
/* display: none으로 숨겨야 숨긴 #app이 자리를 차지하지 않아 모바일 첫 화면이 비지 않습니다. */
body.interview-page-active > #app { display: none !important; }
body.interview-page-active { overflow: hidden !important; }
@media (max-width: 820px) {
  body.interview-page-active { overflow: auto !important; }
}

</style>
