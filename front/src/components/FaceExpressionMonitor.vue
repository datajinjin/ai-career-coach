<script setup>
import { appSessionStorage } from '../services/appStorage.js'
import { onMounted, onBeforeUnmount } from 'vue'

// 독립 실행형 표정 추적기: 기존 UserCamera의 <video>를 읽기만 합니다.
// 카메라 재요청, 새 스트림 생성, 원본 영상 저장/서버 전송을 하지 않습니다.
const props = defineProps({
  hostElement: { type: Object, default: null },
  sessionId: { type: String, required: true }
})
const emit = defineEmits(['summary'])

const STORAGE_KEY = 'interview_ai_expression_summary_v1'
const INTERVAL_MS = 600 // 약 1.7회/초: 기존 자세 분석과 동시 실행 부담 줄이기
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm'
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'

let disposed = false
let timerId = null
let landmarker = null
let isInitializing = false
let initializingFailed = false
let lastVideoTime = -1
let previousScores = null

function newSummary() {
  return {
    version: 1,
    sessionId: props.sessionId,
    status: 'waiting-camera',
    sampledFrames: 0,
    faceFoundFrames: 0,
    smileFrames: 0,
    browFrames: 0,
    movementFrames: 0,
    note: ''
  }
}

function recoverSummary() {
  try {
    const saved = JSON.parse(appSessionStorage().getItem(STORAGE_KEY) || 'null')
    if (saved?.version === 1 && saved.sessionId === props.sessionId) {
      return {
        ...newSummary(),
        ...saved,
        sessionId: props.sessionId
      }
    }
  } catch (error) {
    console.warn('표정 데이터 불러오기 실패:', error)
  }
  return newSummary()
}

let summary = newSummary()

function saveSummary() {
  const copy = { ...summary }
  try {
    appSessionStorage().setItem(STORAGE_KEY, JSON.stringify(copy))
  } catch (error) {
    console.warn('표정 데이터 저장 실패:', error)
  }
  emit('summary', copy)
}

function currentCameraVideo() {
  const host = props.hostElement
  if (!host?.querySelector) return null
  // InterviewerAvatar 안에 포함된 UserCamera의 영상을 재사용합니다.
  return host.querySelector('.camera-column video') ||
    host.querySelector('.user-camera-panel video')
}

async function initializeModel() {
  if (isInitializing || initializingFailed || landmarker || disposed) return
  isInitializing = true
  summary.status = 'loading'
  try {
    const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision')
    const vision = await FilesetResolver.forVisionTasks(WASM_URL)
    const model = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: MODEL_URL,
        delegate: 'CPU'
      },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFaceBlendshapes: true,
      minFaceDetectionConfidence: 0.5,
      minFacePresenceConfidence: 0.5
    })
    if (disposed) {
      model.close()
      return
    }
    landmarker = model
    summary.status = 'running'
    summary.note = ''
    saveSummary()
  } catch (error) {
    initializingFailed = true
    summary.status = 'error'
    summary.note = '표정 분석을 시작하지 못했어요. 네트워크 연결을 확인해 주세요.'
    console.warn('표정 모델 초기화 실패:', error)
    saveSummary()
  } finally {
    isInitializing = false
  }
}

const clip01 = value => Math.max(0, Math.min(1, Number(value) || 0))
function scoresFor(categories) {
  const result = Object.create(null)
  for (const item of categories || []) {
    result[item.categoryName] = clip01(item.score)
  }
  const smile = (clip01(result.mouthSmileLeft) + clip01(result.mouthSmileRight)) / 2
  const brow = Math.max(
    clip01(result.browInnerUp),
    clip01(result.browOuterUpLeft),
    clip01(result.browOuterUpRight)
  )
  const squint = (clip01(result.eyeSquintLeft) + clip01(result.eyeSquintRight)) / 2
  return { smile, brow, squint }
}

function sample() {
  if (disposed || document.visibilityState === 'hidden') return
  const video = currentCameraVideo()
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return
  if (video.currentTime === lastVideoTime) return
  if (!landmarker) {
    if (!initializingFailed) void initializeModel()
    return
  }

  lastVideoTime = video.currentTime
  try {
    const result = landmarker.detectForVideo(video, performance.now())
    summary.sampledFrames += 1
    const categories = result.faceBlendshapes?.[0]?.categories
    if (categories?.length) {
      summary.faceFoundFrames += 1
      const values = scoresFor(categories)
      // 이는 감정 판정이 아닌 얼굴 움직임 계수의 참고용 기준입니다.
      if (values.smile >= 0.35) summary.smileFrames += 1
      if (values.brow >= 0.30) summary.browFrames += 1
      if (previousScores) {
        const delta = Math.abs(values.smile - previousScores.smile) +
          0.8 * Math.abs(values.brow - previousScores.brow) +
          0.5 * Math.abs(values.squint - previousScores.squint)
        if (delta >= 0.12) summary.movementFrames += 1
      }
      previousScores = values
    } else {
      previousScores = null
    }
    if (summary.sampledFrames % 8 === 0) saveSummary()
  } catch (error) {
    summary.status = 'error'
    summary.note = '표정 분석이 중단됐어요.'
    console.warn('표정 분석 실패:', error)
    initializingFailed = true
    saveSummary()
    clearInterval(timerId)
    timerId = null
  }
}

onMounted(() => {
  summary = recoverSummary()
  // 새 면접인 경우 이전 면접 결과를 덮어씁니다.
  saveSummary()
  timerId = setInterval(sample, INTERVAL_MS)
  sample()
})

onBeforeUnmount(() => {
  disposed = true
  if (timerId != null) clearInterval(timerId)
  timerId = null
  try { landmarker?.close() } catch (error) { console.warn(error) }
  landmarker = null
  if (summary.status === 'running') summary.status = 'completed'
  saveSummary()
})
</script>

<template>
  <!-- 화면에는 표시하지 않고 기존 UserCamera의 비디오를 참고합니다. -->
  <span v-if="false" aria-hidden="true"></span>
</template>
