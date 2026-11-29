
<script setup>
import { appSessionStorage } from '../services/appStorage.js'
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
      appSessionStorage().getItem(POSTURE_KEY)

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
      '카메라에 얼굴이 감지된 분석 프레임 비율',
    threshold: 70
  },
  {
    label: '정면 유지 비율',
    value: faceFrontRate.value,
    count: faceFront.value,
    total: faceUsable.value,
    description:
      '얼굴 방향이 정면에 가깝게 분류된 비율',
    threshold: 75
  },
  {
    label: '어깨 수평 비율',
    value: shoulderAlignedRate.value,
    count: shoulderAligned.value,
    total: shoulderUsable.value,
    description:
      '양쪽 어깨가 수평에 가깝게 분류된 비율',
    threshold: 75
  }
])
// 기준값은 아래 개선 안내(feedbackMessages)가 쓰는 기준과 같습니다.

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
      '얼굴 방향과 어깨 위치가 비교적 안정적으로 보였어요. 카메라 각도와 환경에 따라 결과가 달라질 수 있어요.'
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
  <section class="posture-report" aria-labelledby="posture-title">
    <div class="report-header">
      <h3 id="posture-title">자세</h3>
      <p>카메라로 측정한 얼굴 방향과 어깨 기울기예요.</p>
    </div>

    <AppEmptyState
      v-if="!postureData"
      :title="dataMessage"
      description="카메라를 켜지 않았거나 분석 기록이 없으면 자세 지표를 보여 드리지 않아요. 다음 면접에서 카메라를 켜면 확인할 수 있어요."
    />

    <template v-else>
      <div class="metric-grid">
        <article v-for="metric in metrics" :key="metric.label" class="metric-card">
          <div class="metric-top">
            <span class="metric-label">{{ metric.label }}</span>
            <strong class="metric-value">{{ metric.value === null ? '—' : metric.value + '%' }}</strong>
          </div>
          <div
            class="metric-track"
            role="img"
            :aria-label="metric.value === null
              ? `${metric.label}: 분석 표본 부족`
              : `${metric.label} ${metric.value}%, 기준 ${metric.threshold}%`"
          >
            <span class="metric-progress" :style="{ width: (metric.value ?? 0) + '%' }"></span>
            <span class="metric-threshold" :style="{ left: metric.threshold + '%' }"></span>
          </div>
          <p class="metric-standard">
            <template v-if="metric.value === null">분석 표본 부족</template>
            <template v-else>
              기준 {{ metric.threshold }}% 이상 ·
              <strong :class="metric.value >= metric.threshold ? 'ok' : 'low'">
                {{ metric.value >= metric.threshold ? '안정적으로 보였어요' : '조정해 보면 좋아요' }}
              </strong>
            </template>
          </p>
          <p class="metric-description">{{ metric.description }} · {{ metric.count }} / {{ metric.total }} 프레임</p>
        </article>
      </div>

      <div class="feedback-guide">
        <h4>연습 안내</h4>
        <ul>
          <li v-for="(message, index) in feedbackMessages" :key="index">{{ message }}</li>
        </ul>
      </div>

      <div class="detail-section">
        <h4>세부 측정 기록</h4>
        <dl class="detail-grid">
          <div v-for="item in details" :key="item.label" class="detail-item">
            <dt>{{ item.label }}</dt>
            <dd>{{ item.count }}프레임</dd>
          </div>
        </dl>
        <p class="detail-note">자세가 바뀐 횟수가 아니라 해당 자세로 분석된 영상 프레임 수예요.</p>
      </div>
    </template>
  </section>
</template>

<style scoped>
/* 자세 지표 — 값은 global.css의 토큰만 사용합니다. */
.posture-report {
  padding: var(--space-6) var(--space-8);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  color: var(--color-text);
}
.report-header { margin-bottom: var(--space-5); }
.report-header h3 { margin: 0; font-size: var(--fs-xl); }
.report-header p {
  margin: var(--space-1) 0 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-sm);
  line-height: 1.7;
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-3);
}
.metric-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
  padding: var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-surface-muted);
}
.metric-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
}
.metric-label { color: var(--color-text-secondary); font-size: var(--fs-sm); font-weight: var(--fw-semibold); }
.metric-value { font-size: var(--fs-2xl); font-variant-numeric: tabular-nums; }
.metric-track {
  position: relative;
  height: 8px;
  border-radius: var(--radius-pill);
  background: var(--color-border);
}
.metric-progress {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: var(--radius-pill);
  background: var(--color-text-secondary);
}
/* 기준선 */
.metric-threshold {
  position: absolute;
  top: -3px;
  bottom: -3px;
  width: 2px;
  margin-left: -1px;
  border-radius: var(--radius-sm);
  background: var(--color-brand);
}
.metric-standard {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--fs-xs);
  line-height: 1.6;
}
.metric-standard .ok { color: var(--color-success); }
.metric-standard .low { color: var(--color-warning); }
.metric-description {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--fs-xs);
  line-height: 1.6;
  word-break: keep-all;
}

.feedback-guide,
.detail-section { margin-top: var(--space-6); }
.feedback-guide h4,
.detail-section h4 { margin: 0 0 var(--space-3); font-size: var(--fs-base); }
.feedback-guide ul {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding-left: var(--space-5);
  color: var(--color-text-secondary);
  font-size: var(--fs-md);
  line-height: 1.8;
  word-break: keep-all;
}
.detail-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: var(--space-2);
  margin: 0;
}
.detail-item {
  min-width: 0;
  padding: var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}
.detail-item dt { color: var(--color-text-muted); font-size: var(--fs-xs); }
.detail-item dd { margin: var(--space-1) 0 0; font-size: var(--fs-md); font-weight: var(--fw-bold); }
.detail-note {
  margin: var(--space-3) 0 0;
  color: var(--color-text-muted);
  font-size: var(--fs-xs);
  line-height: 1.7;
}

@media (max-width: 860px) {
  .detail-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 720px) {
  .posture-report { padding: var(--space-5); }
  .metric-grid { grid-template-columns: minmax(0, 1fr); }
  .detail-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
