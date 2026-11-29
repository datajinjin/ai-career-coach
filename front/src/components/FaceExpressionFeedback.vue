<script setup>
import { appSessionStorage } from '../services/appStorage.js'
import { computed, onMounted, onBeforeUnmount } from 'vue'
import AppEmptyState from './common/AppEmptyState.vue'

const props = defineProps({
  summary: { type: Object, default: null },
  sessionId: { type: String, required: true },
  embedded: { type: Boolean, default: false }
})
const emit = defineEmits(['close'])
const STORAGE_KEY = 'interview_ai_expression_summary_v1'

function storedSummary() {
  try {
    const item = JSON.parse(appSessionStorage().getItem(STORAGE_KEY) || 'null')
    if (item?.sessionId === props.sessionId) return item
  } catch (error) {
    console.warn('표정 피드백 읽기 실패:', error)
  }
  return null
}

const data = computed(() => {
  const live = props.summary?.sessionId === props.sessionId
    ? props.summary : null
  return live || storedSummary() || {
    status: 'unavailable', sampledFrames: 0, faceFoundFrames: 0,
    smileFrames: 0, browFrames: 0, movementFrames: 0
  }
})

const percent = (part, total) => total > 0
  ? Math.round((Math.max(0, part) / total) * 100)
  : 0

const samples = computed(() => Number(data.value.sampledFrames) || 0)
const valid = computed(() => Number(data.value.faceFoundFrames) || 0)
const sufficient = computed(() => samples.value >= 16 && valid.value >= 12)
const cards = computed(() => [
  // threshold: 아래 연습 안내(advice)가 쓰는 기준과 같습니다. null이면 기준 없는 참고 신호
  { name: '얼굴 감지', value: percent(valid.value, samples.value), detail: '분석한 프레임 중 얼굴 검출 비율', threshold: 55 },
  { name: '입꼬리 상승 신호', value: percent(data.value.smileFrames, valid.value), detail: '얼굴 검출 프레임 중 참고 비율', threshold: null },
  { name: '표정 움직임', value: percent(data.value.movementFrames, valid.value), detail: '눈·눈썹·입꼬리 계수 변화 감지', threshold: 12 },
  { name: '눈썹 움직임', value: percent(data.value.browFrames, valid.value), detail: '눈썹 올림 관련 신호 감지', threshold: null }
])

const advice = computed(() => {
  if (!sufficient.value) return '분석할 수 있는 영상이 부족해요. 밝은 곳에서 카메라를 켜고 다시 연습해 보세요.'
  const movement = percent(data.value.movementFrames, valid.value)
  const face = percent(valid.value, samples.value)
  if (face < 55) return '얼굴이 감지되지 않은 프레임이 많았어요. 카메라 높이와 조명, 얼굴이 화면에 들어오는지 확인해 보세요.'
  if (movement < 12) return '표정 변화가 적은 편이었어요. 인사나 핵심 설명 구간의 표정을 영상으로 확인해 보세요. 표정 변화가 적다고 태도가 나쁘다는 뜻은 아니에요.'
  return '얼굴 움직임이 자연스럽게 관찰됐어요. 표정보다 질문을 듣는 태도와 자연스러운 전달에 집중해 보세요.'
})

function onKeydown(event) {
  if (!props.embedded && event.key === 'Escape') emit('close')
}
onMounted(() => { if (!props.embedded) window.addEventListener('keydown', onKeydown) })
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div :class="embedded ? 'expression-report-block' : 'expression-dim'" @click.self="!embedded && emit('close')">
    <section
      :class="embedded ? 'expression-report-panel' : 'expression-dialog'"
      :role="embedded ? 'region' : 'dialog'"
      :aria-modal="embedded ? undefined : 'true'"
      aria-label="표정 및 얼굴 움직임 분석"
    >
      <div class="expression-heading">
        <div v-if="!embedded" class="expression-heading-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M8 10h.01M16 10h.01M8 15c2.6 2.4 5.4 2.4 8 0" />
          </svg>
        </div>
        <div class="expression-heading-copy">
          <component :is="embedded ? 'h3' : 'h2'" class="expression-title">표정</component>
          <p class="expression-subtitle">면접 중 카메라에 기록된 표정 움직임이에요.</p>
        </div>
        <button
          v-if="!embedded"
          type="button"
          class="expression-close"
          aria-label="표정 결과 닫기"
          @click="emit('close')"
        >✕</button>
      </div>

      <AppEmptyState
        v-if="!sufficient"
        class="expression-empty"
        title="표정 지표를 보여 드리기엔 영상이 부족해요"
        :description="data.note || '카메라가 꺼져 있었거나 얼굴이 잘 보이지 않았어요. 다음 면접에서 밝은 곳에서 카메라를 켜면 확인할 수 있어요.'"
      />
      <div v-else class="expression-summary">
        <span class="expression-summary-dot"></span>
        <div>
          <strong>표정 움직임을 기록했어요</strong>
          <p>화면 속 움직임의 비율이며, 감정이나 자신감 점수가 아니에요.</p>
        </div>
      </div>

      <div v-if="sufficient" class="expression-metric-grid" aria-label="표정 분석 지표">
        <article v-for="card in cards" :key="card.name" class="expression-metric">
          <div class="expression-metric-top">
            <span>{{ card.name }}</span>
            <strong>{{ card.value }}%</strong>
          </div>
          <div
            class="expression-meter"
            role="img"
            :aria-label="card.threshold === null ? `${card.name} ${card.value}%, 기준 없음` : `${card.name} ${card.value}%, 기준 ${card.threshold}%`"
          >
            <span class="expression-meter-fill" :style="{ width: card.value + '%' }"></span>
            <span v-if="card.threshold !== null" class="expression-threshold" :style="{ left: card.threshold + '%' }"></span>
          </div>
          <p class="expression-standard">
            <template v-if="card.threshold === null">기준 없는 참고 신호예요</template>
            <template v-else>
              기준 {{ card.threshold }}% 이상 ·
              <strong :class="card.value >= card.threshold ? 'ok' : 'low'">{{ card.value >= card.threshold ? '기준 이상으로 보였어요' : '기준보다 낮게 보였어요' }}</strong>
            </template>
          </p>
          <p>{{ card.detail }}</p>
        </article>
      </div>

      <div v-if="sufficient" class="expression-tip">
        <div class="expression-tip-label">
          <span class="expression-tip-mark" aria-hidden="true">i</span>
          <strong>연습을 위한 피드백</strong>
        </div>
        <p>{{ advice }}</p>
      </div>

      <p class="expression-note">
        <template v-if="sufficient">얼굴이 인식된 프레임 {{ valid }}개 / 전체 {{ samples }}개 · 조명, 카메라 각도, 말하는 동작에 따라 달라질 수 있어요.</template>
        <!-- 리포트 안에서는 묶음 머리에 같은 안내가 있어 단독 창일 때만 표시 -->
        <template v-if="!embedded">영상은 전송하거나 녹화하지 않고, 계산된 통계만 이 브라우저에 잠시 저장해요.</template>
      </p>
      <button v-if="!embedded" type="button" class="expression-done" @click="emit('close')">결과 화면으로 돌아가기</button>
    </section>
  </div>
</template>

<style scoped>
.expression-report-block { display:block; width:100%; min-width:0; box-sizing:border-box; }
.expression-report-panel { box-sizing:border-box; width:100%; padding:30px 34px 28px; border: 1px solid var(--color-border-strong); border-radius: var(--radius-lg); background: var(--color-surface); color: var(--color-text); }
.expression-heading { display:flex; align-items:flex-start; gap:14px; }
.expression-heading-icon { flex:0 0 42px; height:42px; display:flex; align-items:center; justify-content:center; color: var(--color-text-secondary); background: var(--color-bg); border: 1px solid var(--color-border); border-radius: var(--radius-lg); }
.expression-heading-copy { flex:1; min-width:0; }
.expression-kicker { margin:0 0 5px; color: var(--color-text-muted); font-size: var(--fs-2xs); font-weight: var(--fw-bold); letter-spacing:1.15px; }
.expression-heading h2 { margin:0; font-size: var(--fs-2xl); letter-spacing:-.5px; line-height:1.35; font-weight: var(--fw-extrabold); }
.expression-subtitle { margin:7px 0 0; color: var(--color-text-muted); font-size: var(--fs-sm); line-height:1.7; }
.expression-close { flex-shrink:0; width:36px; height:36px; background: var(--color-surface); border: 1px solid var(--color-border-strong); border-radius: var(--radius-md); cursor:pointer; }
.expression-summary { display:flex; align-items:flex-start; gap:11px; margin-top:20px; padding:14px 16px; border:1px solid var(--color-border); background: var(--color-bg); border-radius: var(--radius-md); }
.expression-summary-dot { display:block; flex:0 0 7px; height:7px; background: var(--color-brand); border-radius: var(--radius-circle); margin-top:7px; }
.expression-summary strong { display:block; font-size: var(--fs-md); line-height:1.45; }
.expression-summary p { margin:5px 0 0; color: var(--color-text-muted); font-size: var(--fs-sm); line-height:1.7; }
.expression-metric-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:11px; margin-top:15px; }
.expression-metric { min-width:0; padding:15px 14px 14px; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface); }
.expression-metric-top { display:flex; align-items:baseline; justify-content:space-between; gap:7px; min-height:30px; }
.expression-metric-top span { font-size: var(--fs-sm); font-weight: var(--fw-semibold); line-height:1.5; color: var(--color-text-secondary); }
.expression-metric-top strong { font-size: var(--fs-2xl); line-height:1.25; color: var(--color-text); font-weight: var(--fw-extrabold); letter-spacing:-.6px; font-variant-numeric:tabular-nums; }
.expression-meter { position:relative; height:8px; border-radius: var(--radius-pill); background: var(--color-border); margin-top:12px; }
.expression-meter-fill { position:absolute; inset:0 auto 0 0; border-radius: var(--radius-pill); background: var(--color-text-secondary); transition:width .3s ease; }
.expression-threshold { position:absolute; top:-3px; bottom:-3px; width:2px; margin-left:-1px; border-radius: var(--radius-sm); background: var(--color-brand); }
.expression-standard { color: var(--color-text-muted); }
.expression-standard .ok { color: var(--color-success); }
.expression-standard .low { color: var(--color-warning); }
.expression-title { margin:0; font-size: var(--fs-xl); letter-spacing:-.5px; line-height:1.35; }
.expression-metric p { margin:10px 0 0; color: var(--color-text-muted); font-size: var(--fs-xs); line-height:1.55; }
.expression-tip { margin-top:16px; padding:16px 18px; background: var(--color-bg); border-radius: var(--radius-md); border-left: 3px solid var(--color-brand); }
.expression-tip-label { display:flex; align-items:center; gap:8px; font-size: var(--fs-md); }
.expression-tip-mark { display:flex; align-items:center; justify-content:center; border:1px solid var(--color-border-strong); color: var(--color-text-muted); border-radius: var(--radius-circle); width:16px; height:16px; font-size: var(--fs-xs); font-weight: var(--fw-bold); font-style:normal; }
.expression-tip p { margin:8px 0 0; color: var(--color-text-secondary); font-size: var(--fs-sm); line-height:1.85; }
.expression-note { margin:14px 0 0; font-size: var(--fs-2xs); line-height:1.7; color: var(--color-text-muted); }
.expression-dim { position:fixed; inset:0; z-index:2147483400; background:rgba(0,0,0,.7); display:flex; align-items:center; justify-content:center; padding:20px; box-sizing:border-box; }
.expression-dialog { width:min(900px,100%); max-height:90dvh; overflow-y:auto; box-sizing:border-box; padding:25px; border-radius: var(--radius-xl); background: var(--color-surface); color: var(--color-text); }
.expression-done { margin-top:18px; min-height:43px; border:0; border-radius: var(--radius-md); width:100%; background: var(--color-surface-dark); color: var(--color-text-on-dark); font-size: var(--fs-sm); font-weight: var(--fw-bold); cursor:pointer; }
@media (max-width:970px) { .expression-metric-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } }
@media (max-width:550px) { .expression-report-panel, .expression-dialog { padding:17px; } .expression-heading { gap:10px; } .expression-heading-icon { flex-basis:36px; height:36px; } .expression-heading h2 { font-size: var(--fs-xl); } .expression-metric { padding:12px; } .expression-metric-top { flex-direction:column; align-items:flex-start; gap:4px; } }
.expression-empty { margin-top: 20px; }
</style>
