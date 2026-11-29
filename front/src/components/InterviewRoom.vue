<script setup>
import {
  ref,
  computed,
  watch,
  onMounted,
  onBeforeUnmount,
  nextTick
} from 'vue'

import { requestAPI } from '../services/interviewApi.js'
import InterviewResultView from './InterviewResultView.vue'
import FaceExpressionMonitor from './FaceExpressionMonitor.vue'
import InterviewerVoice from './InterviewerVoice.vue'
import InterviewerAvatar from './InterviewerAvatar.vue'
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
  resumeContext: { type: Object, default: null }
})

const emit = defineEmits(['back'])
const currentQuestion = ref(props.question)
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
      speechMessage.value = '면접관의 질문이 끝나면 마이크가 자동으로 켜집니다'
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
    const raw = localStorage.getItem(AVATAR_STORAGE_KEY)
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
    localStorage.setItem(AVATAR_STORAGE_KEY, JSON.stringify({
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
  speechMessage.value = '마이크를 연결하고 있습니다'

  try {
    recognition.start()
  } catch (error) {
    micStarting.value = false
    speechMessage.value = '마이크를 자동 시작하지 못했습니다. 버튼을 눌러 다시 시도해 주세요'
    console.warn('마이크 시작 오류:', error)
  }
}

function scheduleAutomaticMicrophone() {
  cancelPendingAutoMic()
  const questionKey = currentQuestionKey()
  waitingForQuestionAudio.value = false
  speechMessage.value = '질문이 끝났습니다. 마이크를 자동으로 켜고 있습니다'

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
    speechMessage.value = '새 질문이 끝나면 마이크가 자동으로 켜집니다'
  }
})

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
    speechMessage.value = '음성을 인식하고 있습니다. 답변 후 마이크 종료하기를 눌러 주세요'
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
      speechMessage.value = '답변이 2000자에 도달했습니다'
      recognition.stop()
    }
  }

  recognition.onerror = event => {
    if (event.error === 'aborted') return
    speechHasError = true
    micStarting.value = false
    const messages = {
      'not-allowed': '마이크 사용 권한이 거부되었습니다',
      'service-not-allowed': '음성 인식 권한이 없습니다',
      'no-speech': '음성이 감지되지 않았습니다',
      'audio-capture': '마이크를 찾을 수 없습니다',
      'network': '음성 인식 서비스 연결에 실패했습니다'
    }
    speechMessage.value = messages[event.error] ||
      '음성 인식 중 오류가 발생했습니다'
  }

  recognition.onend = () => {
    isListening.value = false
    micStarting.value = false
    if (inputMode.value === 'voice' && !speechHasError) {
      speechMessage.value = voiceSpeaking.value
        ? '질문이 끝나면 마이크가 자동으로 켜집니다'
        : '음성 입력이 종료되었습니다. 답변을 확인하고 제출해 주세요'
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
    speechMessage.value = '음성 입력을 종료하는 중입니다'
    return
  }
  if (micStarting.value) {
    recognition.abort()
    micStarting.value = false
    speechMessage.value = '마이크 시작이 취소되었습니다. 다시 눌러 시작할 수 있습니다'
    return
  }

  const wasVoiceMode = inputMode.value === 'voice'
  inputMode.value = 'voice'
  speechHasError = false

  if (voiceSpeaking.value) {
    waitingForQuestionAudio.value = true
    speechMessage.value = '면접관의 질문이 끝나면 마이크가 자동으로 켜집니다'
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
  speechMessage.value = '질문이 끝나면 자동으로 켜집니다. 음성이 재생되지 않으면 버튼을 다시 눌러 주세요'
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
      questionNumber: questionNumber.value,
      history: getRecentHistory(),
      question: currentQuestion.value,
      answer: userAnswer
    })

    if (result.completed === true) {
      if (!result.closingMessage?.trim()) {
        throw new Error('면접 마무리 메시지가 생성되지 않았습니다')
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
    ) throw new Error('다음 질문이 생성되지 않았습니다')

    if (
      !Number.isInteger(result.questionNumber) ||
      result.questionNumber !== questionNumber.value + 1
    ) throw new Error('면접 질문 순서가 올바르지 않습니다')

    saveCurrentAnswer(userAnswer)
    currentQuestion.value = result.followupQuestion.trim()
    currentStage.value = result.stage || '면접 진행'
    questionNumber.value = result.questionNumber
    answer.value = ''
    speechMessage.value = ''
    persistInterview()
  } catch (error) {
    console.error('면접 진행 오류:', error)
    errorMessage.value = error.message || 'AI 요청에 실패했습니다'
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
    :expression-summary="expressionSummary"
    :expression-session-id="expressionSessionId"
    @back="backToClosing"
    @home="goBack"
  />

  <main v-if="!showFeedback" class="interview-page">
    <!-- 페이지를 스크롤하지 않는 고정 헤더 -->
    <header class="session-header">
      <div class="header-title">
        <span class="eyebrow">YOUR PERSONAL INTERVIEW SESSION</span>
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

      <button type="button" class="top-back" :disabled="loading" @click="goBack">
        ← 설정으로
      </button>
    </header>

    <!-- 왼쪽: 실시간 영상 / 오른쪽: 질문·음성·답변 -->
    <div class="session-workspace">
      <section class="interview-stage" aria-label="실시간 면접 영상">
        <div class="stage-top">
          <span><i class="small-dot"></i> AI INTERVIEW SESSION</span>
          <span>INTERVIEW ROOM 01</span>
        </div>

        <div class="avatar-viewport">
          <div class="avatar-scaler">
            <InterviewerAvatar
              v-if="selectedInterviewer"
              :interviewer="selectedInterviewer"
              :speaking="voiceSpeaking"
              :mouth-level="mouthLevel"
            />
            <div v-else class="avatar-note">AI 면접관을 준비하고 있습니다</div>
          </div>
        </div>

        <!-- 기존 UserCamera 비디오를 약 1.7fps로 참조합니다. -->
        <FaceExpressionMonitor
          v-if="expressionSessionId && !completed"
          :host-element="interviewRootRef"
          :session-id="expressionSessionId"
          @summary="expressionSummary = $event"
        />

        <div class="stage-bottom">
          <span>AI 면접관</span>
          <span>{{ completed ? 'INTERVIEW COMPLETED' : voiceSpeaking ? 'INTERVIEWER SPEAKING' : loading ? 'ANALYZING ANSWER' : 'QUESTION READY' }}</span>
        </div>

        <button
          type="button"
          class="history-trigger"
          :disabled="history.length === 0"
          @click="historyOpened = true"
        >
          <span>면접 진행 기록</span>
          <strong>{{ history.length }}개 보기 ↗</strong>
        </button>
        <p v-if="!storageAvailable" class="storage-warning">면접 기록 자동 저장에 실패했습니다.</p>
      </section>

      <div class="conversation-workspace">
        <!-- 현재 질문 -->
        <section v-if="!completed" class="question-panel">
          <div class="panel-head">
            <span class="eyebrow">QUESTION {{ String(questionNumber).padStart(2, '0') }}</span>
            <span class="sub-label">{{ currentStage }}</span>
          </div>
          <div class="question-copy" aria-live="polite">
            <p>{{ currentQuestion }}</p>
          </div>
          <p class="question-status">
            {{ voiceSpeaking ? '면접관이 질문을 말하고 있습니다' : loading ? '다음 질문을 준비하고 있습니다' : '질문 준비 완료' }}
          </p>
        </section>

        <!-- 면접 완료 후 인사 -->
        <section v-else class="closing-panel">
          <span class="eyebrow">INTERVIEW COMPLETED</span>
          <h2>면접이 종료되었습니다</h2>
          <p class="closing-intro">총 {{ history.length }}개 질문을 완료했습니다.</p>
          <div class="closing-copy">{{ closingMessage }}</div>
          <button type="button" class="feedback-open" @click="openFeedback">
            AI 종합 피드백 확인하기 <span>↗</span>
          </button>
        </section>

        <!-- 기존 VOICE READY 제어판을 질문 바로 아래에 유지 -->
        <section class="voice-section" aria-label="AI 면접관 음성 재생">
          <InterviewerVoice
            v-if="voiceGender"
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
              <span class="eyebrow">YOUR RESPONSE</span>
              <h2>나의 답변</h2>
            </div>
            <span class="sub-label">{{ answerLength }} / 2000자</span>
          </div>

          <div class="input-methods">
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

          <div class="speech-slot" role="status" aria-live="polite">
            <span v-if="inputMode === 'voice' && speechMessage" class="speech-status">
              {{ speechMessage }}
            </span>
            <span v-else-if="!speechSupported" class="speech-status">
              현재 브라우저는 음성 인식을 지원하지 않습니다.
            </span>
          </div>

          <form class="answer-form" @submit.prevent="submitAnswer">
            <textarea
              id="interview-answer"
              ref="answerInput"
              v-model="answer"
              maxlength="2000"
              :disabled="loading"
              :readonly="inputMode === 'voice'"
              :placeholder="inputMode === 'keyboard' ? '면접 답변을 작성해 주세요...' : '마이크로 말하면 여기에 답변이 나타납니다...'"
              aria-label="면접 답변"
              @input="errorMessage = ''"
            ></textarea>
            <div class="answer-actions">
              <span>{{ isListening ? '음성 인식 중' : inputMode === 'voice' && waitingForQuestionAudio ? '질문 종료 대기' : '답변 준비' }}</span>
              <button
                type="submit"
                class="submit-button"
                :disabled="loading || isListening || micStarting || !answer.trim()"
              >
                {{ loading ? '다음 질문 생성 중...' : questionNumber === totalQuestions ? '마지막 답변 제출' : '답변 제출 및 다음 질문' }} <span>↗</span>
              </button>
            </div>
            <p v-if="errorMessage" class="answer-error">{{ errorMessage }}</p>
          </form>
        </section>
      </div>
    </div>

    <!-- 기록은 필요할 때 버튼으로 여는 별도 창: 면접 화면 이동 불필요 -->
    <div v-if="historyOpened" class="history-overlay" @click.self="historyOpened = false">
      <section class="history-dialog" role="dialog" aria-modal="true" aria-label="면접 진행 기록">
        <div class="history-dialog-head">
          <div>
            <span class="eyebrow">INTERVIEW HISTORY</span>
            <h2>면접 진행 기록 <small>{{ history.length }}개</small></h2>
          </div>
          <button type="button" class="history-close" aria-label="닫기" @click="historyOpened = false">✕</button>
        </div>
        <div class="history-list">
          <article v-for="item in history" :key="item.number" class="history-item">
            <div class="history-number">QUESTION {{ String(item.number).padStart(2, '0') }} · {{ item.stage }}</div>
            <strong>{{ item.question }}</strong>
            <p>{{ item.answer }}</p>
          </article>
        </div>
      </section>
    </div>
  </main>
    </div>
  </Teleport>
</template>

<style scoped>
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
  background: #f5f5f5;
}

.interview-page {
  position: relative;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  padding: 10px 24px 14px;
  background: #f5f5f5;
  color: #111;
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

.eyebrow {
  display: block;
  color: #888;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.5px;
}

.header-title h1 {
  margin: 7px 0 0;
  font-size: 23px;
  letter-spacing: -1px;
}

.header-details { min-width: 0; }
.header-settings {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 10px;
  color: #555;
  font-size: 12px;
  font-weight: 600;
}
.header-settings span:not(.separator) {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.separator { color: #bbb; }
.header-progress { display: flex; align-items: center; gap: 14px; font-size: 11px; color: #777; }
.header-progress > span { min-width: 65px; white-space: nowrap; }
.header-progress strong { color: #222; font-size: 12px; white-space: nowrap; }
.progress-track { height: 5px; flex: 1; min-width: 70px; border-radius: 10px; background: #ddd; overflow: hidden; }
.progress-fill { height: 100%; background: #111; transition: width .25s ease; }
.top-back { padding: 12px 16px; border: 1px solid #d8d8d8; border-radius: 6px; background: #fff; color: #333; font-size: 12px; font-weight: 600; cursor: pointer; }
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
  min-height: 0;
  padding: 15px;
  border: 1px solid #222;
  border-radius: 10px;
  background: #111;
  color: #fff;
  overflow: hidden;
}
.stage-top, .stage-bottom { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex: 0 0 auto; color: #d6d6d6; font-size: 10px; font-weight: 700; letter-spacing: 1px; }
.stage-top > span:first-child { display: flex; align-items: center; gap: 8px; }
.small-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: #fff; }
.stage-bottom { border-top: 1px solid #383838; padding: 12px 0; }
.avatar-viewport { display: flex; align-items: center; justify-content: center; flex: 1 1 auto; min-height: 0; overflow: hidden; }
/* 기존 아바타/웹캠 크기를 직접 바꾸지 않고 화면 안에서만 축소 */
.avatar-scaler { width: 120%; zoom: .83; }
.avatar-note { padding: 24px; text-align: center; color: #ddd; }
.interview-stage :deep(.avatar-identity) { display: none !important; }
.interview-stage :deep(.user-camera-panel) { color: #fff; }
.interview-stage :deep(.avatar-status) { color: #ddd; }
.history-trigger { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; min-height: 42px; padding: 11px 14px; background: #242424; color: #eee; border: 1px solid #424242; border-radius: 5px; cursor: pointer; font-size: 12px; }
.history-trigger:hover:not(:disabled) { background: #303030; }
.history-trigger:disabled { opacity: .55; cursor: default; }
.storage-warning { color: #ffaaaa; font-size: 11px; margin: 6px 0 0; }

/* 오른쪽 질문 카드 상단을 왼쪽 검은 면접 세션 상단과 정확히 맞춤 */
.conversation-workspace { display: flex; flex-direction: column; justify-content: flex-start; align-self: stretch; gap: 8px; min-width: 0; min-height: 0; margin: 0; padding: 0; overflow: hidden; }
.conversation-workspace > .question-panel { margin: 0 !important; }
.question-panel, .answer-panel, .closing-panel { border: 1px solid #e2e2e2; background: #fff; border-radius: 9px; min-width: 0; }
/* 질문이 한두 줄만 보이던 문제를 해결: 질문 카드의 세로 영역 확대 */
.question-panel { box-sizing: border-box; display: flex; flex-direction: column; flex: 0 0 clamp(185px, 23vh, 230px); min-height: 0; padding: 16px 18px 12px; }
.panel-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex: 0 0 auto; }
.sub-label { color: #888; font-size: 11px; white-space: nowrap; }
/* 긴 질문은 카드 내부에서만 스크롤; 제출 버튼은 아래에서 항상 유지 */
.question-copy { flex: 1 1 auto; min-height: 0; overflow-y: auto; margin-top: 10px; padding-right: 4px; }
.question-copy p { margin: 0; color: #111; font-size: clamp(15px, 1.35vw, 19px); font-weight: 600; line-height: 1.65; white-space: pre-wrap; overflow-wrap: anywhere; }
.question-status { flex: 0 0 auto; margin: 5px 0 0; color: #888; font-size: 10px; }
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
.answer-heading h2 { margin: 4px 0 0; font-size: 18px; }
.input-methods { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; flex: 0 0 auto; }
.method-button { min-width: 0; min-height: 34px; padding: 7px 8px; background: #fff; border: 1px solid #ddd; border-radius: 5px; color: #333; font-size: 11px; font-weight: 600; cursor: pointer; }
.method-button.selected, .method-button.listening { background: #111; color: #fff; border-color: #111; }
.method-button:disabled { opacity: .45; cursor: not-allowed; }
/* 마이크 클릭 전후에도 같은 높이 사용: 제출 버튼 위치 유지 */
.speech-slot { display: flex; align-items: center; flex: 0 0 21px; min-height: 21px; margin-top: 3px; overflow: hidden; }
.speech-status { display: block; margin: 0; padding: 0; color: #666; font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.answer-form { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; margin-top: 5px; }
.answer-form textarea { box-sizing: border-box; flex: 1 1 auto; min-height: 45px; width: 100%; resize: none; padding: 12px 14px; border: 1px solid #ddd; border-radius: 5px; background: #fafafa; font-family: inherit; font-size: 13px; line-height: 1.7; color: #111; outline: none; }
.answer-form textarea:focus { border-color: #111; background: #fff; }
.answer-form textarea:read-only { background: #f6f6f6; }
.answer-actions { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex: 0 0 auto; margin-top: 6px; }
.answer-actions > span { color: #999; font-size: 11px; }
.submit-button, .feedback-open { display: flex; justify-content: space-between; align-items: center; gap: 15px; min-height: 36px; padding: 7px 14px; border: 0; border-radius: 5px; background: #111; color: #fff; font-size: 12px; font-weight: 700; cursor: pointer; }
.submit-button:disabled { opacity: .45; cursor: not-allowed; }
.answer-error { margin: 7px 0 0; color: #b42318; font-size: 11px; }

/* 마무리 화면도 별도의 페이지 스크롤 없이 오른쪽 칸에서 확인 */
.closing-panel { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; gap: 13px; padding: 26px; }
.closing-panel h2 { margin: 0; font-size: 24px; }
.closing-intro { margin: 0; color: #888; font-size: 12px; }
.closing-copy { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 18px; background: #f6f6f6; border-radius: 5px; color: #333; font-size: 14px; line-height: 1.9; white-space: pre-wrap; }
.feedback-open { width: 100%; flex: 0 0 auto; }

/* 기록 팝업: 면접 화면은 그대로 유지 */
.history-overlay { position: fixed; inset: 0; z-index: 1100; display: flex; justify-content: center; align-items: center; padding: 24px; background: rgba(0,0,0,.65); }
.history-dialog { display: flex; flex-direction: column; box-sizing: border-box; width: min(760px, 100%); max-height: min(700px, 88dvh); min-height: 0; padding: 25px; border-radius: 12px; background: #fff; box-shadow: 0 20px 60px rgba(0,0,0,.3); }
.history-dialog-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex: 0 0 auto; padding-bottom: 15px; border-bottom: 1px solid #e5e5e5; }
.history-dialog-head h2 { margin: 9px 0 0; font-size: 23px; }
.history-dialog-head h2 small { color: #888; font-size: 12px; font-weight: 400; }
.history-close { width: 38px; height: 38px; border: 1px solid #ddd; border-radius: 5px; background: #fff; cursor: pointer; }
.history-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; }
.history-item { padding: 18px 2px; border-bottom: 1px solid #eee; }
.history-number { margin-bottom: 10px; color: #777; font-size: 10px; font-weight: 700; letter-spacing: 1px; }
.history-item strong { display: block; font-size: 14px; line-height: 1.7; white-space: pre-wrap; }
.history-item p { margin: 10px 0 0; padding: 13px 15px; border-radius: 5px; background: #f7f7f7; color: #444; font-size: 13px; line-height: 1.8; white-space: pre-wrap; overflow-wrap: anywhere; }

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
  .interview-stage { min-height: 390px; }
  .avatar-viewport { min-height: 280px; }
  .avatar-scaler { zoom: .68; width: 147%; }
  .conversation-workspace { overflow: visible; }
  .question-panel { flex-basis: auto; min-height: 130px; }
  .answer-panel { min-height: 330px; overflow: visible; }
  .answer-form textarea { min-height: 165px; }
  .history-overlay { position: fixed; }
}

@media (max-width: 520px) {
  .header-settings { font-size: 10px; }
  .interview-stage { padding: 12px; }
  .avatar-scaler { zoom: .49; width: 204%; }
  .avatar-viewport { min-height: 235px; }
  .stage-top, .stage-bottom { font-size: 8px; }
  .method-button { font-size: 10px; }
  .history-dialog { padding: 16px; }
}

@media (prefers-reduced-motion: reduce) {
  .progress-fill { transition: none; }
}
</style>

<style>
/* 독립 화면 표시 중 기존 홈 헤더/푸터를 숨김 */
body.interview-page-active > #app { visibility: hidden !important; }
body.interview-page-active { overflow: hidden !important; }
@media (max-width: 820px) {
  body.interview-page-active { overflow: auto !important; }
}

</style>
