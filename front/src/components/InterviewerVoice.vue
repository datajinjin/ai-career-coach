
<script setup>
import { apiFetch } from '../services/apiFetch.js'
import {
  ref,
  computed,
  watch,
  onBeforeUnmount
} from 'vue'
import { API_BASE_URL } from '../services/interviewApi.js'

const props = defineProps({
  text: {
    type: String,
    required: true
  },
  voiceGender: {
    type: String,
    required: true
  },
  personality: {
    type: String,
    required: true
  },
  isClosing: {
    type: Boolean,
    default: false
  }
})

// 부모 면접실에 발화 상태와 음량 전달
const emit = defineEmits([
  'speaking-change',
  'mouth-level'
])

const API_URL = `${API_BASE_URL}/api/interview/speech`

const state = ref('idle')
const message = ref('')
const autoPlay = ref(true)
const speaking = ref(false)

const voiceLabel = computed(() =>
  props.voiceGender === 'male'
    ? '중년 남성 스타일'
    : '중년 여성 스타일'
)

let audio = null
let audioUrl = null
let controller = null
let requestId = 0

// ==========================================
// 1. Web Audio API 분석 상태
// ==========================================

let audioContext = null
let sourceNode = null
let analyser = null
let waveform = null

let analysisFrame = null
let smoothLevel = 0
let lastLevel = -1

function sendMouthLevel(value) {
  const safe = Math.min(
    1,
    Math.max(0, value)
  )

  const rounded = Math.round(safe * 100) / 100

  if (lastLevel === rounded) return

  lastLevel = rounded

  emit('mouth-level', rounded)
}

// ==========================================
// 2. 실제 소리 크기 분석
// ==========================================

function analyzeAudio() {
  analysisFrame = null

  if (
    !audio ||
    !analyser ||
    !waveform ||
    audio.paused ||
    audio.ended ||
    audioContext?.state !== 'running'
  ) {
    sendMouthLevel(0)
    return
  }

  // 실제 재생 중인 음성 파형 읽기
  analyser.getByteTimeDomainData(waveform)

  let sum = 0

  for (let i = 0; i < waveform.length; i++) {
    const sample = (waveform[i] - 128) / 128
    sum += sample * sample
  }

  // RMS: 음성 파형의 평균적인 크기
  const rms = Math.sqrt(sum / waveform.length)

  // 작은 배경 잡음 제거 및 0~1 변환
  const target = Math.min(
    1,
    Math.max(0, (rms - 0.012) * 12)
  )

  // 입이 너무 빠르게 떨리지 않도록 보간
  smoothLevel =
    smoothLevel * 0.58 +
    target * 0.42

  const level =
    smoothLevel < 0.035
      ? 0
      : smoothLevel

  sendMouthLevel(level)

  analysisFrame =
    requestAnimationFrame(analyzeAudio)
}

function stopAnalysis() {
  if (analysisFrame !== null) {
    cancelAnimationFrame(analysisFrame)
    analysisFrame = null
  }

  smoothLevel = 0
  sendMouthLevel(0)
}

function startAnalysis() {
  stopAnalysis()

  if (!analyser) return

  analysisFrame =
    requestAnimationFrame(analyzeAudio)
}

// ==========================================
// 3. 음성 재생 상태
// ==========================================

function setSpeaking(value) {
  const next = Boolean(value)

  if (speaking.value !== next) {
    speaking.value = next
    emit('speaking-change', next)
  }

  if (next) {
    startAnalysis()
  } else {
    stopAnalysis()
  }
}

// ==========================================
// 4. AudioContext 관리
// ==========================================

function ensureAudioContext() {
  if (audioContext?.state !== 'closed' && audioContext) {
    return audioContext
  }

  const AudioContextClass =
    window.AudioContext ||
    window.webkitAudioContext

  if (!AudioContextClass) return null

  audioContext = new AudioContextClass()

  return audioContext
}

// 사용자 클릭 시 오디오 분석 기능 활성화
function activateAudioContext() {
  try {
    const context = ensureAudioContext()

    if (context?.state === 'suspended') {
      context.resume().catch(error => {
        console.warn(
          '오디오 분석 활성화 실패:',
          error
        )
      })
    }
  } catch (error) {
    console.warn(
      '오디오 분석 초기화 실패:',
      error
    )
  }
}

// 오디오를 분석기와 스피커에 연결
function connectAudioGraph() {
  const context = ensureAudioContext()

  if (!context || !audio) return

  try {
    sourceNode = context.createMediaElementSource(audio)

    analyser = context.createAnalyser()
    analyser.fftSize = 1024
    analyser.smoothingTimeConstant = 0.5

    // 생성된 음성이
    // 분석기와 실제 스피커를 모두 거치도록 연결
    sourceNode.connect(analyser)
    analyser.connect(context.destination)

    waveform = new Uint8Array(
      analyser.fftSize
    )

  } catch (error) {
    console.warn(
      '음성 분석 연결 실패:',
      error
    )

    try {
      sourceNode?.disconnect()
      analyser?.disconnect()
    } catch (disconnectError) {
      console.warn(disconnectError)
    }

    sourceNode = null
    analyser = null
    waveform = null
  }
}

// ==========================================
// 5. 음성 리소스 정리
// ==========================================

function releaseAudio() {
  setSpeaking(false)

  if (audio) {
    audio.onplaying = null
    audio.onpause = null
    audio.onwaiting = null
    audio.onended = null
    audio.onerror = null

    audio.pause()
    audio.removeAttribute('src')
    audio = null
  }

  if (sourceNode) {
    sourceNode.disconnect()
    sourceNode = null
  }

  if (analyser) {
    analyser.disconnect()
    analyser = null
  }

  waveform = null

  if (audioUrl) {
    URL.revokeObjectURL(audioUrl)
    audioUrl = null
  }
}

// ==========================================
// 6. 음성 중지
// ==========================================

function stop() {
  requestId += 1

  if (controller) {
    controller.abort()
    controller = null
  }

  if (audio) {
    audio.pause()

    try {
      audio.currentTime = 0
    } catch (error) {
      console.warn(error)
    }

    state.value = 'ready'
    message.value = '음성 재생을 멈췄어요'
  } else {
    state.value = 'idle'
    message.value = ''
  }

  setSpeaking(false)
}

// ==========================================
// 7. 현재 질문 음성 재생
// ==========================================

async function playAudio() {
  if (state.value === 'loading') return

  // 클릭 시 AudioContext 활성화 시도
  activateAudioContext()

  if (!audio) {
    await generateAudio(true)
    return
  }

  const targetAudio = audio
  const currentId = requestId

  targetAudio.pause()
  targetAudio.currentTime = 0

  try {
    await targetAudio.play()

    if (
      currentId !== requestId ||
      targetAudio !== audio
    ) return

    state.value = 'playing'
    message.value = 'AI 면접관이 말하고 있어요'

    setSpeaking(true)

  } catch (error) {
    if (
      currentId !== requestId ||
      targetAudio !== audio ||
      error.name === 'AbortError'
    ) return

    setSpeaking(false)
    state.value = 'ready'

    message.value =
      error.name === 'NotAllowedError'
        ? '브라우저가 자동 재생을 막았어요. 질문 듣기를 눌러 주세요.'
        : '음성을 재생하지 못했어요. 다시 시도해 주세요.'

    console.warn('음성 재생 오류:', error)
  }
}

// ==========================================
// 8. 백엔드 음성 생성 요청
// ==========================================

async function generateAudio(shouldPlay = true) {
  if (
    !props.text.trim() ||
    !['male', 'female'].includes(props.voiceGender)
  ) return

  if (controller) {
    controller.abort()
    controller = null
  }

  releaseAudio()

  const currentId = ++requestId

  const activeController = new AbortController()
  controller = activeController

  state.value = 'loading'
  message.value = 'AI 면접관 음성을 준비하고 있어요'

  try {
    const response = await apiFetch(API_URL, {
      method: 'POST',

      headers: {
        'Content-Type': 'application/json'
      },

      body: JSON.stringify({
        text: props.text,
        voiceGender: props.voiceGender,
        personality: props.personality
      }),

      signal: activeController.signal
    })

    if (!response.ok) {
      const errorData = await response
        .json()
        .catch(() => null)

      throw new Error(
        errorData?.message ||
        '면접관 음성을 만들지 못했어요'
      )
    }

    const blob = await response.blob()

    if (currentId !== requestId) return

    if (
      blob.size === 0 ||
      !blob.type.includes('audio')
    ) {
      throw new Error(
        '음성을 재생할 수 없어요. 다시 시도해 주세요'
      )
    }

    audioUrl = URL.createObjectURL(blob)
    audio = new Audio(audioUrl)

    // 실제 WAV 음성 연결
    connectAudioGraph()

    audio.onplaying = () => {
      state.value = 'playing'
      message.value = 'AI 면접관이 말하고 있어요'
      setSpeaking(true)
    }

    audio.onpause = () => {
      setSpeaking(false)

      if (state.value === 'playing') {
        state.value = 'ready'
        message.value = '음성 재생이 일시 중지됐어요'
      }
    }

    audio.onwaiting = () => {
      stopAnalysis()
    }

    audio.onended = () => {
      state.value = 'ready'
      message.value = '음성 재생이 끝났어요'
      setSpeaking(false)
    }

    audio.onerror = () => {
      state.value = 'error'
      message.value = '음성을 재생할 수 없어요'
      setSpeaking(false)
    }

    state.value = 'ready'
    message.value = '음성이 준비됐어요'

    if (shouldPlay) {
      await playAudio()
    }

  } catch (error) {
    if (
      error.name === 'AbortError' ||
      currentId !== requestId
    ) return

    state.value = 'error'
    setSpeaking(false)

    // 네트워크 오류(TypeError)는 브라우저 원문(영어) 대신 한국어로 안내합니다.
    message.value = error instanceof TypeError
      ? '면접관 음성을 불러오지 못했어요. 네트워크를 확인하거나 질문을 글로 확인해 주세요.'
      : error.message || '음성을 만들지 못했어요'

    console.error('AI 면접관 음성 오류:', error)

  } finally {
    if (
      currentId === requestId &&
      controller === activeController
    ) {
      controller = null
    }
  }
}

// ==========================================
// 9. 자동 재생 설정
// ==========================================

function toggleAutoPlay() {
  autoPlay.value = !autoPlay.value

  if (!autoPlay.value) {
    stop()
  } else {
    message.value =
      '다음 질문부터 자동으로 재생해요'
  }
}

// ==========================================
// 10. 면접 질문 변경 감지
// ==========================================

watch(
  () => [
    props.text,
    props.voiceGender,
    props.personality
  ],
  () => {
    stop()
    releaseAudio()

    state.value = 'idle'
    message.value = ''

    if (
      props.text.trim() &&
      props.voiceGender
    ) {
      generateAudio(autoPlay.value)
    }
  },
  { immediate: true }
)

// 면접실에서 직접 음성 중지 가능
defineExpose({ stop })

onBeforeUnmount(() => {
  stop()
  releaseAudio()

  if (audioContext) {
    audioContext.close().catch(error => {
      console.warn('오디오 종료 오류:', error)
    })

    audioContext = null
  }
})
</script>

<template>
  <section class="voice-panel">
    <div class="voice-header">
      <div class="voice-title">
        <span class="voice-symbol">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M11 5 6 9H3v6h3l5 4V5Z"/>
            <path d="M15 9a5 5 0 0 1 0 6"/>
            <path d="M18 6a9 9 0 0 1 0 12"/>
          </svg>
        </span>

        <div>
          <strong>AI 면접관 음성</strong>
          <p>{{ voiceLabel }} · {{ personality }}</p>
        </div>
      </div>
    </div>

    <div class="voice-actions">
      <button
        type="button"
        class="play-button"
        :disabled="state === 'loading'"
        @click="playAudio"
      >
        <span>
          {{ state === 'loading'
            ? '음성 준비 중'
            : state === 'playing'
              ? '처음부터 다시 듣기'
              : isClosing
                ? '마무리 인사 듣기'
                : '질문 듣기'
          }}
        </span>
        <span>▶</span>
      </button>

      <button
        type="button"
        class="stop-button"
        :disabled="
          state !== 'playing' &&
          state !== 'loading'
        "
        @click="stop"
      >
        ■ 중지
      </button>

      <button
        type="button"
        class="autoplay-button"
        :aria-pressed="autoPlay"
        @click="toggleAutoPlay"
      >
        자동 재생 {{ autoPlay ? '켜짐' : '꺼짐' }}
      </button>
    </div>

    <p class="voice-status" role="status">
      <span
        class="status-dot"
        :class="{ active: speaking }"
      ></span>

      {{ message }}
    </p>
  </section>
</template>

<style scoped>
.voice-panel {
  margin-top: 20px;
  padding: 22px 25px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.voice-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 15px;
  margin-bottom: 20px;
}

.voice-title {
  display: flex;
  align-items: center;
  gap: 13px;
}

.voice-symbol {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  background: var(--color-surface-dark);
  color: var(--color-text-on-dark);
  border-radius: var(--radius-circle);
}

.voice-title strong {
  color: var(--color-text);
  font-size: var(--fs-base);
}

.voice-title p {
  margin: 6px 0 0;
  color: var(--color-text-muted);
  font-size: var(--fs-xs);
}

.voice-indicator {
  color: var(--color-text-muted);
  font-size: var(--fs-2xs);
  letter-spacing: 1px;
  font-weight: var(--fw-bold);
}

.voice-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.voice-actions button {
  min-height: 43px;
  padding: 12px 16px;
  border-radius: var(--radius-sm);
  font-size: var(--fs-sm);
  font-weight: var(--fw-bold);
  cursor: pointer;
}

.play-button {
  flex: 1;
  min-width: 160px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: var(--color-surface-dark);
  border: 1px solid var(--color-border-emphasis);
  color: var(--color-text-on-dark);
}

.play-button:hover:not(:disabled) {
  background: var(--color-surface-dark-raised);
}

.stop-button,
.autoplay-button {
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  color: var(--color-text-secondary);
}

.stop-button:hover:not(:disabled),
.autoplay-button:hover {
  border-color: var(--color-border-emphasis);
}

.voice-actions button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.voice-status {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 17px 0 0;
  color: var(--color-text-muted);
  font-size: var(--fs-xs);
  line-height: 1.7;
}

.status-dot {
  flex-shrink: 0;
  width: 7px;
  height: 7px;
  margin-right: 9px;
  border-radius: var(--radius-circle);
  background: var(--color-text-muted);
}

.status-dot.active {
  background: var(--color-surface-dark);
  animation: blink 1s ease-in-out infinite;
}

@keyframes blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}
</style>
