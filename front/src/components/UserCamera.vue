
<script setup>
import { isDemoMode } from '../demo/demoMode.js'
import { appLocalStorage, appSessionStorage } from '../services/appStorage.js'
import {
  ref,
  onMounted,
  onBeforeUnmount
} from 'vue'

// 데모 모드에서는 카메라를 켜지 않습니다. (MediaPipe도 불러오지 않음)
const demo = isDemoMode()

import {
  FilesetResolver,
  FaceLandmarker,
  PoseLandmarker
} from '@mediapipe/tasks-vision'

import {
  loadInterviewDraft
} from '../services/interviewDraft.js'

// ==========================================
// 1. 카메라 상태
// ==========================================

const videoRef = ref(null)

const cameraOn = ref(false)
const cameraStarting = ref(false)
const cameraSupported = ref(true)

const errorMessage = ref('')
const warningMessage = ref('')

let cameraStream = null
let requestId = 0
let destroyed = false

// ==========================================
// 2. 자세 분석 저장 정보
// ==========================================

const POSTURE_KEY =
  'interview_ai_posture_summary_v1'

const AVATAR_KEY =
  'interview_ai_avatar_v1'

let summary = null
let lastSavedAt = 0

// ==========================================
// 3. 현재 면접 식별
// ==========================================

// 기존 문제를 개선한 부분
// 우선 AI 면접관 선택 시 저장한 정보를 사용

function getInterviewIdentity() {
  let questionNumber = 1

  try {
    const draft = loadInterviewDraft()

    if (
      Number.isInteger(draft?.room?.questionNumber)
    ) {
      questionNumber =
        draft.room.questionNumber
    }
  } catch (error) {
    console.warn(
      '면접 초안 확인 실패:',
      error
    )
  }

  // 1순위: 기존 면접관 선택 정보
  try {
    const raw = appLocalStorage().getItem(
      AVATAR_KEY
    )

    if (raw) {
      const saved = JSON.parse(raw)

      if (
        typeof saved.identity === 'string'
      ) {
        const identity =
          JSON.parse(saved.identity)

        if (
          typeof identity.firstQuestion === 'string' &&
          identity.firstQuestion.trim() &&
          typeof identity.company === 'string' &&
          typeof identity.position === 'string' &&
          typeof identity.personality === 'string'
        ) {
          return {
            key: saved.identity,
            questionNumber
          }
        }
      }
    }
  } catch (error) {
    console.warn(
      '면접관 식별 정보 확인 실패:',
      error
    )
  }

  // 2순위: 기존 면접 초안 정보
  try {
    const draft = loadInterviewDraft()

    if (!draft?.settings || !draft?.room) {
      return null
    }

    const { settings, room } = draft

    const firstQuestion =
      Array.isArray(room.history) &&
      room.history.length > 0
        ? room.history[0].question
        : room.question

    if (
      typeof firstQuestion !== 'string' ||
      !firstQuestion.trim()
    ) {
      return null
    }

    return {
      key: JSON.stringify({
        company: settings.company,
        position: settings.position,
        personality: settings.personality,
        firstQuestion
      }),
      questionNumber
    }
  } catch (error) {
    console.error(
      '면접 식별 정보 생성 실패:',
      error
    )

    return null
  }
}

// ==========================================
// 4. 새로운 측정 기록 생성
// ==========================================

function createEmptySummary(identity) {
  return {
    version: 1,
    identity: identity.key,

    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),

    lastQuestionNumber:
      identity.questionNumber,

    cameraSessions: 0,

    face: {
      checked: 0,
      visible: 0,
      usable: 0,
      front: 0,
      turned: 0,
      tilted: 0
    },

    shoulders: {
      checked: 0,
      usable: 0,
      aligned: 0,
      tilted: 0
    }
  }
}

// ==========================================
// 5. 측정 결과 저장
// ==========================================

function saveSummary(force = false) {
  if (!summary) return false

  const now = performance.now()

  // 너무 잦은 저장 방지
  if (
    !force &&
    now - lastSavedAt < 2500
  ) {
    return true
  }

  try {
    summary.updatedAt =
      new Date().toISOString()

    const draft = loadInterviewDraft()

    if (
      Number.isInteger(
        draft?.room?.questionNumber
      )
    ) {
      summary.lastQuestionNumber =
        Math.max(
          summary.lastQuestionNumber,
          draft.room.questionNumber
        )
    }

    appSessionStorage().setItem(
      POSTURE_KEY,
      JSON.stringify(summary)
    )

    lastSavedAt = now

    return true

  } catch (error) {
    console.error(
      '자세 분석 기록 저장 실패:',
      error
    )

    errorMessage.value =
      '자세 분석 결과를 저장하지 못했어요. 브라우저 저장 설정을 확인해 주세요.'

    return false
  }
}

// ==========================================
// 6. 카메라 시작 시 기록 준비
// ==========================================

function prepareSummary() {
  const identity = getInterviewIdentity()

  if (!identity) {
    summary = null

    errorMessage.value =
      '면접 정보를 확인하지 못해 자세 기록을 저장할 수 없어요.'

    console.error(
      '자세 분석 기록 생성 실패: 면접 식별 정보 없음'
    )

    return false
  }

  let previous = null

  try {
    const raw =
      appSessionStorage().getItem(POSTURE_KEY)

    if (raw) {
      previous = JSON.parse(raw)
    }
  } catch (error) {
    console.warn(
      '기존 자세 기록 복원 실패:',
      error
    )
  }

  const canRestore =
    previous?.version === 1 &&
    previous.identity === identity.key &&
    previous.face &&
    previous.shoulders &&
    Number.isInteger(
      previous.lastQuestionNumber
    ) &&
    previous.lastQuestionNumber <=
      identity.questionNumber

  summary = canRestore
    ? previous
    : createEmptySummary(identity)

  summary.cameraSessions += 1

  lastSavedAt = 0

  // 중요: 카메라를 켜자마자 기록 생성
  const saved = saveSummary(true)

  if (saved) {
    console.log(
      '자세 분석 기록 저장 시작:',
      {
        identity: summary.identity,
        cameraSessions:
          summary.cameraSessions
      }
    )
  }

  return saved
}

// ==========================================
// 7. 얼굴 분석 결과 누적
// ==========================================

function recordFaceResult(status) {
  if (!summary || status === null) return

  const face = summary.face

  face.checked += 1

  if (status === 'missing') return

  face.visible += 1

  if (status === 'unknown') return

  face.usable += 1

  if (status === 'front') {
    face.front += 1
  } else if (status === 'turned') {
    face.turned += 1
  } else if (status === 'tilted') {
    face.tilted += 1
  }
}

// ==========================================
// 8. 어깨 분석 결과 누적
// ==========================================

function recordShoulderResult(status) {
  if (!summary || status === null) return

  const shoulders = summary.shoulders

  shoulders.checked += 1

  if (status === 'unknown') return

  shoulders.usable += 1

  if (status === 'aligned') {
    shoulders.aligned += 1
  } else if (status === 'tilted') {
    shoulders.tilted += 1
  }
}

// ==========================================
// 9. MediaPipe 모델 설정
// ==========================================

const WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm'

const FACE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'

const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'

let visionPromise = null
let faceModelPromise = null
let poseModelPromise = null

let faceDetector = null
let poseDetector = null

function getVision() {
  if (!visionPromise) {
    visionPromise =
      FilesetResolver.forVisionTasks(
        WASM_URL
      ).catch(error => {
        visionPromise = null
        throw error
      })
  }

  return visionPromise
}

function getFaceDetector() {
  if (!faceModelPromise) {
    faceModelPromise = getVision()
      .then(vision =>
        FaceLandmarker.createFromOptions(
          vision,
          {
            baseOptions: {
              modelAssetPath: FACE_MODEL_URL,
              delegate: 'CPU'
            },

            runningMode: 'VIDEO',
            numFaces: 1
          }
        )
      )
      .catch(error => {
        faceModelPromise = null
        throw error
      })
  }

  return faceModelPromise
}

function getPoseDetector() {
  if (!poseModelPromise) {
    poseModelPromise = getVision()
      .then(vision =>
        PoseLandmarker.createFromOptions(
          vision,
          {
            baseOptions: {
              modelAssetPath: POSE_MODEL_URL,
              delegate: 'CPU'
            },

            runningMode: 'VIDEO',
            numPoses: 1
          }
        )
      )
      .catch(error => {
        poseModelPromise = null
        throw error
      })
  }

  return poseModelPromise
}

// ==========================================
// 10. 얼굴 방향 판정
// ==========================================

function inspectFace(landmarks, video) {
  if (!landmarks) {
    return {
      status: 'missing',
      warning: {
        key: 'face-missing',
        message:
          '얼굴이 잘 보이지 않아요. 카메라 위치를 확인해 주세요.'
      }
    }
  }

  const leftEye = landmarks[33]
  const rightEye = landmarks[263]
  const nose = landmarks[1]

  if (!leftEye || !rightEye || !nose) {
    return {
      status: 'unknown',
      warning: null
    }
  }

  const dx =
    (rightEye.x - leftEye.x) *
    video.videoWidth

  const dy =
    (rightEye.y - leftEye.y) *
    video.videoHeight

  const tilt =
    Math.atan2(
      Math.abs(dy),
      Math.abs(dx)
    ) * 180 / Math.PI

  if (tilt > 14) {
    return {
      status: 'tilted',
      warning: {
        key: 'head-tilt',
        message:
          '고개가 기울어져 보여요. 자세를 확인해 주세요.'
      }
    }
  }

  const eyeCenterX =
    (leftEye.x + rightEye.x) / 2

  const eyeDistance =
    Math.abs(
      rightEye.x - leftEye.x
    )

  if (eyeDistance < 0.02) {
    return {
      status: 'unknown',
      warning: null
    }
  }

  const offset =
    Math.abs(
      nose.x - eyeCenterX
    ) / eyeDistance

  if (offset > 0.23) {
    return {
      status: 'turned',
      warning: {
        key: 'head-turn',
        message:
          '얼굴을 카메라 정면으로 향해 주세요.'
      }
    }
  }

  return {
    status: 'front',
    warning: null
  }
}

// ==========================================
// 11. 어깨 기울기 판정
// ==========================================

function inspectShoulders(
  landmarks,
  video
) {
  if (!landmarks) {
    return {
      status: 'unknown',
      warning: null
    }
  }

  const left = landmarks[11]
  const right = landmarks[12]

  if (!left || !right) {
    return {
      status: 'unknown',
      warning: null
    }
  }

  if (
    (left.visibility ?? 1) < 0.6 ||
    (right.visibility ?? 1) < 0.6
  ) {
    return {
      status: 'unknown',
      warning: null
    }
  }

  const dx =
    (right.x - left.x) *
    video.videoWidth

  const dy =
    (right.y - left.y) *
    video.videoHeight

  if (
    Math.abs(dx) <
    video.videoWidth * 0.12
  ) {
    return {
      status: 'unknown',
      warning: null
    }
  }

  const angle =
    Math.atan2(
      Math.abs(dy),
      Math.abs(dx)
    ) * 180 / Math.PI

  if (angle > 12) {
    return {
      status: 'tilted',
      warning: {
        key: 'shoulder-tilt',
        message:
          '어깨가 기울어져 보여요. 앉은 자세를 확인해 주세요.'
      }
    }
  }

  return {
    status: 'aligned',
    warning: null
  }
}

// ==========================================
// 12. 자세 알림 관리
// ==========================================

const WARNING_HOLD_MS = 1800
const WARNING_COOLDOWN_MS = 12000
const WARNING_DISPLAY_MS = 2800

let stableWarningKey = ''
let stableSince = 0

let warnedKey = ''
let lastWarningAt = -Infinity

let warningTimer = null

function clearWarning() {
  warningMessage.value = ''

  if (warningTimer !== null) {
    clearTimeout(warningTimer)
    warningTimer = null
  }
}

function resetWarningState() {
  stableWarningKey = ''
  stableSince = 0

  warnedKey = ''
  lastWarningAt = -Infinity

  clearWarning()
}

function showWarning(message) {
  clearWarning()

  warningMessage.value = message

  warningTimer = setTimeout(() => {
    warningMessage.value = ''
    warningTimer = null
  }, WARNING_DISPLAY_MS)
}

function processWarning(warning, now) {
  if (!warning) {
    stableWarningKey = ''
    stableSince = 0
    warnedKey = ''
    return
  }

  if (
    warning.key !== stableWarningKey
  ) {
    stableWarningKey = warning.key
    stableSince = now
    warnedKey = ''
    return
  }

  if (
    now - stableSince <
    WARNING_HOLD_MS
  ) {
    return
  }

  if (warnedKey === warning.key) {
    return
  }

  if (
    now - lastWarningAt <
    WARNING_COOLDOWN_MS
  ) {
    return
  }

  warnedKey = warning.key
  lastWarningAt = now

  showWarning(warning.message)
}

// ==========================================
// 13. 분석 루프
// ==========================================

let analysisFrame = null
let analysisToken = 0

let lastAnalyzedAt = 0
let lastVideoTime = -1

const ANALYSIS_INTERVAL = 350

function stopAnalysis() {
  analysisToken += 1

  if (analysisFrame !== null) {
    cancelAnimationFrame(analysisFrame)
    analysisFrame = null
  }

  lastAnalyzedAt = 0
  lastVideoTime = -1

  resetWarningState()

  // 분석 종료 시 마지막 수치 저장
  saveSummary(true)
}

async function startAnalysis() {
  const currentToken = ++analysisToken

  const results = await Promise.allSettled([
    getFaceDetector(),
    getPoseDetector()
  ])

  if (
    destroyed ||
    currentToken !== analysisToken ||
    !cameraOn.value
  ) {
    return
  }

  faceDetector =
    results[0].status === 'fulfilled'
      ? results[0].value
      : null

  poseDetector =
    results[1].status === 'fulfilled'
      ? results[1].value
      : null

  if (!faceDetector && !poseDetector) {
    showWarning(
      '얼굴·어깨 분석을 시작하지 못했어요.'
    )

    console.error(
      '얼굴·어깨 분석 모델 로드 실패:',
      results
    )

    return
  }

  lastAnalyzedAt = 0
  lastVideoTime = -1

  function detectFrame(now) {
    if (
      destroyed ||
      currentToken !== analysisToken ||
      !cameraOn.value
    ) {
      return
    }

    analysisFrame =
      requestAnimationFrame(detectFrame)

    if (
      now - lastAnalyzedAt <
      ANALYSIS_INTERVAL
    ) {
      return
    }

    const video = videoRef.value

    if (
      !video ||
      video.readyState < 2 ||
      !video.videoWidth ||
      !video.videoHeight
    ) {
      return
    }

    if (
      video.currentTime ===
      lastVideoTime
    ) {
      return
    }

    lastAnalyzedAt = now
    lastVideoTime = video.currentTime

    let faceWarning = null
    let shoulderWarning = null

    // 얼굴 분석
    if (faceDetector) {
      try {
        const result =
          faceDetector.detectForVideo(
            video,
            now
          )

        const inspection =
          inspectFace(
            result.faceLandmarks?.[0],
            video
          )

        recordFaceResult(
          inspection.status
        )

        faceWarning =
          inspection.warning

      } catch (error) {
        console.error(
          '얼굴 분석 오류:',
          error
        )

        faceDetector = null
      }
    }

    // 어깨 분석
    if (poseDetector) {
      try {
        const result =
          poseDetector.detectForVideo(
            video,
            now
          )

        const inspection =
          inspectShoulders(
            result.landmarks?.[0],
            video
          )

        recordShoulderResult(
          inspection.status
        )

        shoulderWarning =
          inspection.warning

      } catch (error) {
        console.error(
          '어깨 분석 오류:',
          error
        )

        poseDetector = null
      }
    }

    // 기존 짧은 알림 유지
    processWarning(
      shoulderWarning || faceWarning,
      now
    )

    // 분석 결과 자동 저장
    saveSummary()
  }

  analysisFrame =
    requestAnimationFrame(detectFrame)
}

// ==========================================
// 14. 카메라 초기화
// ==========================================

onMounted(() => {
  cameraSupported.value = Boolean(
    window.isSecureContext &&
    navigator.mediaDevices?.getUserMedia
  )
})

// ==========================================
// 15. 카메라 종료
// ==========================================

function releaseStream(stream) {
  if (!stream) return

  stream.getTracks().forEach(track => {
    track.stop()
  })
}

function stopCamera() {
  requestId += 1

  stopAnalysis()

  cameraStarting.value = false
  cameraOn.value = false

  if (videoRef.value) {
    videoRef.value.pause()
    videoRef.value.srcObject = null
  }

  if (cameraStream) {
    releaseStream(cameraStream)
    cameraStream = null
  }
}

// ==========================================
// 16. 카메라 시작
// ==========================================

async function startCamera() {
  if (
    !cameraSupported.value ||
    cameraOn.value ||
    cameraStarting.value
  ) {
    return
  }

  const currentRequest = ++requestId

  cameraStarting.value = true
  errorMessage.value = ''

  try {
    const stream =
      await navigator.mediaDevices.getUserMedia({
        audio: false,

        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 }
        }
      })

    if (
      destroyed ||
      currentRequest !== requestId
    ) {
      releaseStream(stream)
      return
    }

    cameraStream = stream

    const videoTrack =
      stream.getVideoTracks()[0]

    if (videoTrack) {
      videoTrack.onended = () => {
        if (cameraStream === stream) {
          stopCamera()

          errorMessage.value =
            '카메라 연결이 끊겼어요.'
        }
      }
    }

    const video = videoRef.value

    if (!video) {
      throw new Error(
        '카메라 화면을 찾을 수 없어요.'
      )
    }

    video.srcObject = stream
    cameraOn.value = true

    // 중요:
    // 영상 재생을 기다리기 전에
    // 현재 면접의 자세 기록을 먼저 생성
    prepareSummary()

    await video.play()

    if (
      destroyed ||
      currentRequest !== requestId
    ) {
      return
    }

    startAnalysis().catch(error => {
      console.error(
        '자세 분석 시작 오류:',
        error
      )
    })

  } catch (error) {
    if (
      destroyed ||
      currentRequest !== requestId
    ) {
      return
    }

    console.error(
      '카메라 연결 오류:',
      error
    )

    stopCamera()

    const messages = {
      NotAllowedError:
        '카메라 권한이 거부됐어요. 주소창의 카메라 아이콘에서 허용해 주세요. 카메라 없이도 면접은 계속할 수 있어요.',

      NotFoundError:
        '연결된 카메라를 찾을 수 없어요. 카메라 없이도 면접은 계속할 수 있어요.',

      NotReadableError:
        '카메라를 쓸 수 없어요. 다른 프로그램에서 사용 중인지 확인해 주세요.',

      OverconstrainedError:
        '이 카메라는 필요한 영상 설정을 지원하지 않아요.',

      SecurityError:
        '보안 설정 때문에 카메라를 쓸 수 없어요.'
    }

    // 알 수 없는 오류는 브라우저 원문(영어) 대신 한국어 안내를 보여 줍니다. (원문은 위 콘솔 로그에 남음)
    errorMessage.value =
      messages[error.name] ||
      '카메라를 시작하지 못했어요. 카메라 없이도 면접은 계속할 수 있어요.'

  } finally {
    if (currentRequest === requestId) {
      cameraStarting.value = false
    }
  }
}

// ==========================================
// 17. 카메라 버튼
// ==========================================

function toggleCamera() {
  if (demo) return
  if (
    cameraOn.value ||
    cameraStarting.value
  ) {
    stopCamera()
    return
  }

  startCamera()
}

// ==========================================
// 18. 컴포넌트 종료
// ==========================================

onBeforeUnmount(() => {
  destroyed = true

  stopCamera()

  faceModelPromise
    ?.then(detector => detector.close())
    .catch(() => {})

  poseModelPromise
    ?.then(detector => detector.close())
    .catch(() => {})
})
</script>

<template>
  <section class="user-camera-panel">

    <div class="camera-preview">

      <video
        ref="videoRef"
        class="camera-video"
        :class="{ visible: cameraOn }"
        autoplay
        muted
        playsinline
      ></video>

      <div
        v-if="!cameraOn"
        class="camera-placeholder"
      >
        <svg
          width="44"
          height="44"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.3"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <rect
            x="2"
            y="5"
            width="15"
            height="14"
            rx="2"
          />

          <path d="m17 10 5-3v10l-5-3"/>
        </svg>

        <strong>
          {{ cameraStarting
            ? '카메라 연결 중'
            : '카메라가 꺼져 있어요'
          }}
        </strong>

        <span>
          카메라를 켜고 면접 자세를 확인해 보세요
        </span>
      </div>

      <div
        v-if="cameraOn"
        class="live-indicator"
      >
        <span class="live-dot"></span>
        사용 중
      </div>

      <!-- 얼굴·어깨 자세 알림 -->
      <Transition name="toast">
        <div
          v-if="warningMessage"
          class="posture-toast"
          role="status"
          aria-live="polite"
        >
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <circle cx="12" cy="12" r="10"/>
            <path d="M12 7v6"/>
            <path d="M12 17h.01"/>
          </svg>

          <span>{{ warningMessage }}</span>
        </div>
      </Transition>

    </div>

    <div class="camera-header">
      <div class="camera-title">
        <strong>나의 면접 화면</strong>
      </div>

      <div
        class="camera-state"
        :class="{ active: cameraOn }"
      >
        <span class="state-dot"></span>
        {{ cameraOn ? '켜짐' : '꺼짐' }}
      </div>
    </div>

    <button
      type="button"
      class="camera-button"
      :class="{ enabled: cameraOn }"
      :disabled="!cameraSupported || demo"
      :aria-pressed="cameraOn"
      @click="toggleCamera"
    >
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <rect
          x="2"
          y="5"
          width="15"
          height="14"
          rx="2"
        />

        <path d="m17 10 5-3v10l-5-3"/>
      </svg>

      <span>
        {{ cameraStarting
          ? '카메라 연결 취소'
          : cameraOn
            ? '카메라 끄기'
            : '카메라 켜기'
        }}
      </span>
    </button>

    <p
      v-if="demo"
      class="camera-demo-note"
    >
      데모에서는 카메라를 쓰지 않아요. 리포트에서 샘플 자세·표정 지표를 볼 수 있어요.
    </p>

    <p
      v-else-if="!cameraSupported"
      class="camera-error"
    >
      이 브라우저에서는 카메라를 쓸 수 없어요.
      최신 Chrome에서 다시 시도해 주세요.
    </p>

    <p
      v-else-if="errorMessage"
      class="camera-error"
      role="alert"
    >
      {{ errorMessage }}
    </p>

    <p class="camera-note">
      영상은 저장하거나 서버로 전송하지 않습니다.
      자세 분석 숫자만 브라우저 탭에 임시 저장합니다.
    </p>

  </section>
</template>

<style scoped>
.user-camera-panel {
  display: flex;
  flex-direction: column;
  align-items: center;

  width: 100%;
  max-width: 360px;

  margin: 0;
  padding: 0;

  background: transparent;
  border: none;
  box-shadow: none;

  color: inherit;
}

/* AI 면접관과 같은 영상 크기 */

.camera-preview {
  position: relative;

  width: 290px;
  max-width: 100%;
  height: 360px;

  margin: 0 auto;
  overflow: hidden;

  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl);

  background: var(--color-surface-dark);

  box-shadow: var(--shadow-md);
}

.camera-video {
  display: block;

  width: 100%;
  height: 100%;

  object-fit: cover;
  transform: scaleX(-1);

  opacity: 0;
}

.camera-video.visible {
  opacity: 1;
}

/* 카메라 OFF */

.camera-placeholder {
  position: absolute;
  inset: 0;

  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;

  gap: 12px;
  padding: 22px;

  color: var(--color-text-on-dark-muted);
  text-align: center;
}

.camera-placeholder strong {
  color: var(--color-text-on-dark-muted);
  font-size: var(--fs-md);
}

.camera-placeholder span {
  color: var(--color-text-on-dark-muted);
  font-size: var(--fs-xs);
  line-height: 1.7;
}

/* 카메라 라벨 */

.camera-overlay-label {
  position: absolute;
  top: 12px;
  left: 12px;

  padding: 7px 9px;

  background: rgba(0, 0, 0, 0.55);
  color: var(--color-text-on-dark);

  border-radius: var(--radius-sm);

  font-size: var(--fs-2xs);
  font-weight: var(--fw-bold);
  letter-spacing: 1px;
}

.live-indicator {
  position: absolute;
  right: 12px;
  bottom: 12px;

  display: flex;
  align-items: center;
  gap: 6px;

  padding: 7px 9px;

  background: rgba(0, 0, 0, 0.65);
  color: var(--color-text-on-dark);

  border-radius: var(--radius-sm);

  font-size: var(--fs-2xs);
  font-weight: var(--fw-bold);
  letter-spacing: 1px;
}

.live-dot {
  width: 6px;
  height: 6px;

  border-radius: var(--radius-circle);
  background: var(--color-surface);

  animation: pulse 1.5s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
}

/* 잠깐 나타나는 자세 알림 */

.posture-toast {
  position: absolute;

  left: 12px;
  right: 12px;
  bottom: 42px;

  z-index: 5;

  display: flex;
  align-items: center;
  gap: 10px;

  padding: 12px 14px;

  border: 1px solid rgba(255,255,255,0.18);
  border-radius: var(--radius-md);

  background: rgba(15,15,15,0.92);
  color: var(--color-text-on-dark);

  box-shadow: var(--shadow-md);

  font-size: var(--fs-xs);
  font-weight: var(--fw-semibold);
  line-height: 1.6;
}

.posture-toast svg {
  flex-shrink: 0;
}

.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(10px);
}

/* 카메라 이름과 상태 */

.camera-header {
  display: flex;
  justify-content: center;
  align-items: center;

  gap: 12px;

  width: 290px;
  max-width: 100%;

  margin-top: 15px;
}

.camera-title strong {
  font-size: var(--fs-md);
  font-weight: var(--fw-semibold);
}

.camera-state {
  display: flex;
  align-items: center;
  gap: 6px;

  opacity: 0.8;
  font-size: var(--fs-2xs);
  font-weight: var(--fw-bold);
}

.state-dot {
  width: 7px;
  height: 7px;

  border-radius: var(--radius-circle);
  background: var(--color-text-muted);
}

.camera-state.active .state-dot {
  background: var(--color-success-on-dark);
}

/* 카메라 버튼 */

.camera-button {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 9px;

  width: 290px;
  max-width: 100%;

  margin-top: 15px;
  padding: 12px 16px;

  border: 1px solid currentColor;
  border-radius: var(--radius-md);

  background: transparent;
  color: inherit;

  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);

  cursor: pointer;

  transition:
    background 0.2s ease,
    opacity 0.2s ease;
}

.camera-button:hover:not(:disabled) {
  background: rgba(127,127,127,0.12);
}

.camera-button.enabled {
  background: rgba(127,127,127,0.08);
}

.camera-button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* 안내 */

.camera-note {
  width: 290px;
  max-width: 100%;

  margin: 13px 0 0;

  opacity: 0.65;

  font-size: var(--fs-2xs);
  line-height: 1.7;
  text-align: center;
}

.camera-demo-note {
  width: 290px;
  max-width: 100%;
  margin: 12px 0 0;
  color: var(--color-text-on-dark-muted);
  font-size: var(--fs-xs);
  line-height: 1.6;
  word-break: keep-all;
}

.camera-error {
  width: 290px;
  max-width: 100%;

  margin: 12px 0 0;

  color: var(--color-error-on-dark);
  font-size: var(--fs-xs);
  font-weight: var(--fw-bold);
  line-height: 1.8;
  text-align: center;
  word-break: keep-all;
}

/* 모바일 */

@media (max-width: 760px) {
  .camera-preview {
    width: 250px;
    height: 320px;
  }

  .camera-header,
  .camera-button,
  .camera-note,
  .camera-error {
    width: 250px;
  }
}

/* 애니메이션 접근성 */

@media (prefers-reduced-motion: reduce) {
  .live-dot {
    animation: none;
  }

  .toast-enter-active,
  .toast-leave-active {
    transition: none;
  }
}
</style>
