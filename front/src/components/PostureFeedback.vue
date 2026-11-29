
<script setup>
import {
  ref,
  computed,
  watch,
  nextTick
} from 'vue'
import AppEmptyState from './common/AppEmptyState.vue'

// ==========================================
// 1. 면접 정보
// ==========================================

const props = defineProps({
  company: {
    type: String,
    default: ''
  },
  position: {
    type: String,
    default: ''
  },
  personality: {
    type: String,
    default: ''
  },
  history: {
    type: Array,
    default: () => []
  },
  active: {
    type: Boolean,
    default: false
  }
})

// ==========================================
// 2. 저장된 자세 분석 데이터
// ==========================================

const POSTURE_KEY =
  'interview_ai_posture_summary_v1'

const postureData = ref(null)
const dataMessage = ref('')

// 현재 면접의 식별 정보
function getInterviewIdentity() {
  const firstQuestion =
    props.history?.[0]?.question

  if (!firstQuestion) return null

  return JSON.stringify({
    company: props.company,
    position: props.position,
    personality: props.personality,
    firstQuestion
  })
}

// ==========================================
// 3. 측정 데이터 불러오기
// ==========================================

function loadPostureData() {
  postureData.value = null
  dataMessage.value = ''

  const identity = getInterviewIdentity()

  if (!identity) {
    dataMessage.value =
      '면접 기록을 확인하지 못해 자세 분석 결과를 불러오지 못했어요.'
    return
  }

  try {
    const raw =
      sessionStorage.getItem(POSTURE_KEY)

    if (!raw) {
      dataMessage.value =
        '이번 면접의 카메라 분석 기록이 없어요.'
      return
    }

    const saved = JSON.parse(raw)

    // 다른 면접의 측정 결과는 표시하지 않음
    if (
      saved.version !== 1 ||
      saved.identity !== identity
    ) {
      dataMessage.value =
        '이번 면접의 자세 분석 기록이 없어요.'
      return
    }

    if (
      !saved.face ||
      !saved.shoulders
    ) {
      dataMessage.value =
        '저장된 자세 분석 기록을 읽지 못했어요.'
      return
    }

    postureData.value = saved

  } catch (error) {
    console.error(
      '자세 분석 결과 불러오기 실패:',
      error
    )

    dataMessage.value =
      '자세 분석 결과를 불러오지 못했어요.'
  }
}

// ==========================================
// 4. 안전한 숫자 처리
// ==========================================

function safeNumber(value) {
  return Number.isFinite(value) &&
    value >= 0
      ? value
      : 0
}

function getPercentage(part, total) {
  if (total < 10) return null

  return Math.round(
    Math.min(100, part / total * 100)
  )
}

// ==========================================
// 5. 분석 통계 계산
// ==========================================

const face = computed(() =>
  postureData.value?.face || null
)

const shoulders = computed(() =>
  postureData.value?.shoulders || null
)

const faceChecked = computed(() =>
  safeNumber(face.value?.checked)
)

const faceVisible = computed(() =>
  safeNumber(face.value?.visible)
)

const faceUsable = computed(() =>
  safeNumber(face.value?.usable)
)

const faceFront = computed(() =>
  safeNumber(face.value?.front)
)

const shoulderUsable = computed(() =>
  safeNumber(shoulders.value?.usable)
)

const shoulderAligned = computed(() =>
  safeNumber(shoulders.value?.aligned)
)

// 얼굴이 화면에 감지된 비율
const faceVisibleRate = computed(() =>
  getPercentage(
    faceVisible.value,
    faceChecked.value
  )
)

// 얼굴 방향을 분석할 수 있었던
// 프레임 중 정면으로 분류된 비율
const faceFrontRate = computed(() =>
  getPercentage(
    faceFront.value,
    faceUsable.value
  )
)

// 양쪽 어깨가 감지된 프레임 중
// 수평에 가깝게 분류된 비율
const shoulderAlignedRate = computed(() =>
  getPercentage(
    shoulderAligned.value,
    shoulderUsable.value
  )
)

// ==========================================
// 6. 분석 카드 데이터
// ==========================================

const metrics = computed(() => [
  {
    label: '얼굴 감지 비율',
    value: faceVisibleRate.value,
    count: faceVisible.value,
    total: faceChecked.value,
    description:
      '카메라에 얼굴이 감지된 분석 프레임 비율'
  },
  {
    label: '정면 유지 비율',
    value: faceFrontRate.value,
    count: faceFront.value,
    total: faceUsable.value,
    description:
      '얼굴 방향이 정면에 가깝게 분류된 비율'
  },
  {
    label: '어깨 수평 비율',
    value: shoulderAlignedRate.value,
    count: shoulderAligned.value,
    total: shoulderUsable.value,
    description:
      '양쪽 어깨가 수평에 가깝게 분류된 비율'
  }
])

// ==========================================
// 7. 개선 안내 생성
// ==========================================

const feedbackMessages = computed(() => {
  if (!postureData.value) return []

  const messages = []

  if (
    faceVisibleRate.value !== null &&
    faceVisibleRate.value < 70
  ) {
    messages.push(
      '일부 구간에서 얼굴이 잘 감지되지 않았어요. 카메라 위치와 조명을 확인해 보세요.'
    )
  }

  if (
    faceFrontRate.value !== null &&
    faceFrontRate.value < 75
  ) {
    messages.push(
      '얼굴이 정면에서 벗어나거나 기울어진 프레임이 많은 편이었어요. 카메라 방향을 의식하며 연습해 보세요.'
    )
  }

  if (
    shoulderAlignedRate.value !== null &&
    shoulderAlignedRate.value < 75
  ) {
    messages.push(
      '어깨가 기울어져 보이는 프레임이 많은 편이었어요. 앉은 위치와 카메라가 수평인지 확인해 보세요.'
    )
  }

  const hasEnoughData =
    faceVisibleRate.value !== null ||
    faceFrontRate.value !== null ||
    shoulderAlignedRate.value !== null

  if (!hasEnoughData) {
    messages.push(
      '분석할 수 있는 영상이 부족해요. 다음에는 카메라를 켜고 얼굴과 양쪽 어깨가 잘 보이게 해 주세요.'
    )
  } else if (messages.length === 0) {
    messages.push(
      '얼굴 방향과 어깨 위치가 비교적 안정적이었어요. 카메라 각도와 환경에 따라 결과가 달라질 수 있어요.'
    )
  }

  return messages
})

// ==========================================
// 8. 측정 세부 기록
// ==========================================

const details = computed(() => {
  if (!postureData.value) return []

  return [
    {
      label: '얼굴 정면',
      count: safeNumber(face.value?.front)
    },
    {
      label: '얼굴 좌우 회전',
      count: safeNumber(face.value?.turned)
    },
    {
      label: '고개 기울임',
      count: safeNumber(face.value?.tilted)
    },
    {
      label: '어깨 수평',
      count: safeNumber(
        shoulders.value?.aligned
      )
    },
    {
      label: '어깨 기울임',
      count: safeNumber(
        shoulders.value?.tilted
      )
    }
  ]
})

// ==========================================
// 9. 피드백 화면 진입 감지
// ==========================================

// 카메라가 종료되면서 저장된
// 마지막 측정값을 다시 불러옴

watch(
  () => props.active,
  async isActive => {
    if (!isActive) return

    await nextTick()
    loadPostureData()
  },
  { immediate: true }
)
</script>

<template>
  <section class="posture-report">

    <!-- ==================================
         1. 제목
    =================================== -->

    <div class="report-header">
      <div>
        <h2>얼굴 및 자세 분석</h2>

        <p>
          카메라로 측정한 얼굴 방향과 어깨 기울기예요.
        </p>
      </div>

      <div class="header-icon">
        <svg
          width="23"
          height="23"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="8" r="4"/>
          <path d="M5 21v-2a7 7 0 0 1 14 0v2"/>
          <path d="M2 10V5a3 3 0 0 1 3-3h3"/>
          <path d="M22 10V5a3 3 0 0 0-3-3h-3"/>
        </svg>
      </div>
    </div>

    <!-- ==================================
         2. 기록이 없는 경우
    =================================== -->

    <AppEmptyState
      v-if="!postureData"
      :title="dataMessage"
      description="카메라를 쓰지 않았거나 분석 기록이 없으면 자세를 평가하지 않아요."
    />

    <!-- ==================================
         3. 자세 분석 결과
    =================================== -->

    <template v-else>

      <div class="metric-grid">
        <div
          v-for="metric in metrics"
          :key="metric.label"
          class="metric-card"
        >
          <span class="metric-label">
            {{ metric.label }}
          </span>

          <strong class="metric-value">
            {{ metric.value === null
              ? '—'
              : metric.value + '%'
            }}
          </strong>

          <div class="metric-track">
            <div
              class="metric-progress"
              :style="{
                width:
                  (metric.value ?? 0) + '%'
              }"
            ></div>
          </div>

          <span class="metric-count">
            {{ metric.count }} /
            {{ metric.total }} 프레임
          </span>

          <p class="metric-description">
            {{ metric.value === null
              ? '분석 표본 부족'
              : metric.description
            }}
          </p>
        </div>
      </div>

      <!-- 개선 안내 -->
      <div class="feedback-guide">
        <h3>자세 개선 안내</h3>

        <p
          v-for="(message, index) in feedbackMessages"
          :key="index"
          class="feedback-message"
        >
          {{ message }}
        </p>
      </div>

      <!-- 상세 측정 기록 -->
      <div class="detail-section">
        <h3>세부 측정 기록</h3>

        <div class="detail-grid">
          <div
            v-for="item in details"
            :key="item.label"
            class="detail-item"
          >
            <span>{{ item.label }}</span>

            <strong>
              {{ item.count }}프레임
            </strong>
          </div>
        </div>

        <p class="detail-note">
          자세가 바뀐 횟수가 아니라 해당 자세로 분석된 영상 프레임 수예요.
        </p>
      </div>

      <!-- 측정 범위 안내 -->
      <div class="analysis-note">
        <strong>분석 결과 안내</strong>

        <p>
          카메라가 켜진 동안 분석된 프레임 기준이며, 시선·집중력·자신감·감정을 측정한 결과가 아니에요.
          웹캠 높이, 조명, 각도에 따라 달라지니 연습용 참고 지표로 활용해 주세요.
        </p>
      </div>

    </template>
  </section>
</template>

<style scoped>
.posture-report {
  margin-top: 28px;
  padding: 30px 35px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  color: var(--color-text);
}

/* 제목 */

.report-header {
  display: flex;
  justify-content: space-between;
  align-items: start;
  gap: 15px;
  margin-bottom: 28px;
}

.report-eyebrow,
.section-eyebrow {
  color: var(--color-text-muted);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-bold);
  letter-spacing: 1.8px;
}

.report-header h2 {
  margin: 11px 0;
  font-size: var(--fs-3xl);
  letter-spacing: -0.7px;
}

.report-header p {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--fs-sm);
  line-height: 1.8;
}

.header-icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-circle);
}

/* 결과 없음 */




/* 지표 카드 */

.metric-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.metric-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 20px 17px;
  background: var(--color-bg);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.metric-label {
  color: var(--color-text-muted);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
}

.metric-value {
  margin-top: 16px;
  font-size: var(--fs-4xl);
  line-height: 1.2;
  letter-spacing: -1px;
}

.metric-track {
  width: 100%;
  height: 5px;
  margin-top: 18px;
  background: var(--color-border-strong);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.metric-progress {
  height: 100%;
  background: var(--color-surface-dark);
  border-radius: var(--radius-lg);
  transition: width 0.3s ease;
}

.metric-count {
  margin-top: 11px;
  color: var(--color-text-muted);
  font-size: var(--fs-xs);
}

.metric-description {
  margin: 10px 0 0;
  color: var(--color-text-muted);
  font-size: var(--fs-xs);
  line-height: 1.7;
}

/* 개선 안내 */

.feedback-guide {
  margin-top: 28px;
  padding: 24px;
  background: var(--color-bg);
  border-radius: var(--radius-md);
}

.feedback-guide h3,
.detail-section h3 {
  margin: 10px 0 18px;
  font-size: var(--fs-lg);
}

.feedback-message {
  margin: 0 0 12px;
  color: var(--color-text-secondary);
  font-size: var(--fs-md);
  line-height: 1.9;
}

.feedback-message:last-child {
  margin-bottom: 0;
}

/* 세부 기록 */

.detail-section {
  margin-top: 28px;
}

.detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.detail-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 15px 17px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  font-size: var(--fs-sm);
}

.detail-item span {
  color: var(--color-text-muted);
}

.detail-item strong {
  color: var(--color-text);
  white-space: nowrap;
}

.detail-note {
  margin: 13px 0 0;
  color: var(--color-text-muted);
  font-size: var(--fs-xs);
  line-height: 1.7;
}

/* 분석 참고사항 */

.analysis-note {
  margin-top: 28px;
  padding-top: 22px;
  border-top: 1px solid var(--color-border);
}

.analysis-note strong {
  font-size: var(--fs-sm);
}

.analysis-note p {
  margin: 10px 0 0;
  color: var(--color-text-muted);
  font-size: var(--fs-xs);
  line-height: 1.9;
}

@media (max-width: 760px) {
  .posture-report {
    padding: 24px 20px;
  }

  .metric-grid {
    grid-template-columns: 1fr;
  }

  .metric-card {
    padding: 18px;
  }

  .detail-grid {
    grid-template-columns: 1fr;
  }
}
</style>
