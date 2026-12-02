<script setup>
// 자기소개서 근거 평가 카드: 문항 유형 · 기준 충족도 · 근거 표시(밑줄+번호)가 들어간 답변 · 기준별 판정 · STAR · 먼저 고칠 점
// state: { status: 'loading' | 'done' | 'error' | 'tooLong', evaluation, message }
import { computed } from 'vue'
import AppCard from '../common/AppCard.vue'
import AppButton from '../common/AppButton.vue'
import AppNotice from '../common/AppNotice.vue'
import ResumePrivacyNotice from '../resume/ResumePrivacyNotice.vue'
import { isDemoMode } from '../../demo/demoMode.js'
import { LOW_CONFIDENCE_RATIO, scoreQuestion, evidenceMatches, splitByEvidence, mergeEvidenceRanges, rangeNumber } from '../../services/evaluationScore.mjs'
import { LEVEL_CLASS, STAR_LABELS, STAR_CLASS } from './levelStyle.js'

const props = defineProps({
  state: { type: Object, required: true },
  answer: { type: String, required: true }, // 앞뒤 공백을 뺀 답변 (근거 위치 기준)
  rubric: { type: Object, required: true }
})
const emit = defineEmits(['retry', 'guide', 'reliability'])

const demo = isDemoMode()
const evaluation = computed(() => (props.state.status === 'done' ? props.state.evaluation : null))
const item = computed(() => evaluation.value?.item || null)
const score = computed(() => (item.value ? scoreQuestion(item.value, props.rubric) : null))
const score100 = computed(() => (score.value?.max ? Math.round((score.value.points / score.value.max) * 100) : null))
const lowConfidence = computed(() => {
  const s = score.value
  const decidable = s ? s.judged + s.undetermined : 0
  return decidable > 0 && s.undetermined / decidable > LOW_CONFIDENCE_RATIO
})

const ranges = computed(() => (item.value ? mergeEvidenceRanges(props.answer, item.value) : []))
const parts = computed(() => splitByEvidence(props.answer, ranges.value))
const rows = computed(() => (item.value?.criteria || []).map(criterion => {
  const definition = props.rubric.criteria.find(entry => entry.id === criterion.id) || { name: criterion.id, anchors: {} }
  return {
    ...criterion,
    name: definition.name,
    anchor: definition.anchors?.[criterion.level] || '',
    evidence: (criterion.evidence || []).filter(e => evidenceMatches(props.answer, e))
  }
}))
const judgedRows = computed(() => rows.value.filter(row => row.level !== '해당 없음'))
const notApplicableNames = computed(() => rows.value.filter(row => row.level === '해당 없음').map(row => row.name))
</script>

<template>
  <AppCard class="evidence-card" aria-labelledby="resume-evidence-title">
    <div class="evidence-head">
      <h2 id="resume-evidence-title" class="evidence-title">근거 평가</h2>
      <span class="beta-chip">{{ rubric.status }}</span>
      <span class="head-links">
        <button type="button" class="link-button" aria-haspopup="dialog" @click="emit('guide')">기준 보기</button>
        <button type="button" class="link-button" aria-haspopup="dialog" @click="emit('reliability')">이 평가는 얼마나 믿을 수 있나요?</button>
      </span>
    </div>
    <p class="evidence-intro">내 답변에서 그대로 옮긴 문장을 근거로 기준마다 판정해요. 근거를 확인할 수 없는 판정은 '판단 보류'로 둬요.</p>
    <ResumePrivacyNotice id="evidence-privacy" purpose="평가" />

    <div v-if="state.status === 'loading'" class="evidence-loading" role="status" aria-live="polite">
      <span class="spinner" aria-hidden="true"></span>
      <span>{{ demo ? '샘플 근거 평가를 불러오고 있어요' : '근거 평가를 만들고 있어요 · 보통 5~15초 걸려요' }}</span>
    </div>

    <div v-else-if="state.status === 'error'" class="evidence-failed">
      <AppNotice tone="error">{{ state.message || '근거 평가를 만들지 못했어요. 잠시 후 다시 시도해 주세요.' }}</AppNotice>
      <AppButton variant="secondary" size="sm" @click="emit('retry')">근거 평가 다시 시도</AppButton>
    </div>

    <AppNotice v-else-if="state.status === 'tooLong'" tone="info" class="evidence-notice">{{ state.message }}</AppNotice>

    <template v-else-if="item">
      <p class="type-line">
        문항 유형 <strong>{{ evaluation.questionType?.label || '기타' }}</strong> <span class="muted">(질문 문구로 자동 분류해요)</span>
        <template v-for="note in evaluation.questionType?.notes || []" :key="note"><br><span class="muted">{{ note }}</span></template>
      </p>

      <div class="score-row">
        <p class="score">기준 충족도 <strong>{{ score100 ?? '—' }}</strong><span class="score-max"> / 100</span></p>
        <p class="score-detail">
          판정 기준 {{ score.judged }}개<template v-if="score.undetermined"> · 판단 보류 {{ score.undetermined }}개</template><template v-if="score.notApplicable"> · 해당 없음 {{ score.notApplicable }}개</template>
          · {{ rubric.version }}
        </p>
      </div>
      <AppNotice v-if="lowConfidence" tone="info" class="evidence-notice">판단 보류가 많아 이 점수의 신뢰도가 낮아요. 기준별 판정과 근거를 함께 봐 주세요.</AppNotice>

      <div class="evidence-layout">
        <div class="answer-box">
          <span class="answer-tag">내 답변 · 근거 문장은 밑줄과 번호로 표시해요</span>
          <p class="answer-text">
            <template v-for="(part, index) in parts" :key="index">
              <mark v-if="part.evidenceIndex !== null" class="evidence-mark">{{ part.text }}<span class="evidence-ref">[근거 {{ part.evidenceIndex + 1 }}]</span></mark>
              <template v-else>{{ part.text }}</template>
            </template>
          </p>
        </div>

        <ul class="criteria" aria-label="기준별 판정">
          <li v-for="row in judgedRows" :key="row.id" class="criterion">
            <div class="criterion-main">
              <span class="criterion-name">{{ row.name }}</span>
              <span :class="['level-chip', LEVEL_CLASS[row.level]]">{{ row.level }}</span>
            </div>
            <p v-if="row.reason" class="criterion-reason">{{ row.reason }}</p>
            <p v-for="evidence in row.evidence" :key="evidence.start" class="detail-line">
              <span class="detail-label">[근거 {{ rangeNumber(ranges, evidence) }}]</span>“{{ evidence.text }}”
            </p>
            <p v-if="row.missing && row.missing.length" class="detail-line">
              <span class="detail-label">빠진 요소</span>{{ row.missing.join(', ') }}
            </p>
            <p v-if="row.nextStep" class="detail-line">
              <span class="detail-label">개선 제안</span>{{ row.nextStep }}
            </p>
            <p v-if="row.anchor" class="detail-line muted">
              <span class="detail-label">기준 문장 ({{ row.level }})</span>{{ row.anchor }}
            </p>
          </li>
          <li v-if="notApplicableNames.length" class="criterion na-line">
            <span class="level-chip level-na">해당 없음</span> {{ notApplicableNames.join(', ') }} — 이 문항 유형에는 적용하지 않아요.
          </li>
        </ul>
      </div>

      <div v-if="item.star" class="star" aria-label="STAR 점검">
        <span class="star-title">STAR 점검</span>
        <span v-for="(label, key) in STAR_LABELS" :key="key" :class="['level-chip', STAR_CLASS[item.star[key]?.state] || 'level-weak']">
          {{ label }} {{ item.star[key]?.state || '없음' }}
        </span>
      </div>

      <div v-if="item.oneFix || item.rewriteTemplate" class="fix">
        <p v-if="item.oneFix" class="fix-line"><span class="fix-label">먼저 고칠 한 가지</span>{{ item.oneFix }}</p>
        <p v-if="item.rewriteTemplate" class="fix-line"><span class="fix-label">고쳐 써 보기</span>{{ item.rewriteTemplate }}</p>
        <p v-if="item.rewriteTemplate" class="fix-note">[ ] 칸은 직접 겪은 사실로만 채워 주세요. AI가 대신 채우지 않아요.</p>
      </div>
    </template>
  </AppCard>
</template>

<style scoped src="../../styles/evaluation.css"></style>
<style scoped>
.evidence-card { margin-top: var(--space-5); }
.evidence-head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-3); }
.evidence-title { margin: 0; font-size: var(--fs-2xl); letter-spacing: -.5px; }
.beta-chip {
  padding: 1px var(--space-2);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
  color: var(--color-text-secondary);
  font-size: var(--fs-xs);
  font-weight: var(--fw-bold);
  line-height: 1.6;
}
.head-links { display: inline-flex; flex-wrap: wrap; gap: var(--space-1) var(--space-4); margin-left: auto; }
.evidence-intro { margin: var(--space-2) 0 0; color: var(--color-text-secondary); font-size: var(--fs-md); line-height: 1.7; word-break: keep-all; }
.evidence-loading { display: flex; align-items: center; gap: var(--space-2); margin-top: var(--space-4); color: var(--color-text-secondary); font-size: var(--fs-md); }
.spinner {
  width: var(--space-4);
  height: var(--space-4);
  border: 3px solid var(--color-brand-subtle);
  border-top-color: var(--color-brand);
  border-radius: var(--radius-circle);
  animation: evidence-spin .9s linear infinite;
}
@keyframes evidence-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .spinner { animation-duration: 2.4s; } }
.evidence-failed { display: grid; justify-items: start; gap: var(--space-2); margin-top: var(--space-4); }
.evidence-notice { margin-top: var(--space-3); }
.type-line { margin: var(--space-4) 0 0; color: var(--color-text); font-size: var(--fs-md); line-height: 1.7; word-break: keep-all; }
.muted { color: var(--color-text-secondary); }
.score-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-1) var(--space-3); margin-top: var(--space-3); }
.score { margin: 0; color: var(--color-text-secondary); font-size: var(--fs-md); font-weight: var(--fw-semibold); }
.score strong { color: var(--color-text); font-size: var(--fs-3xl); }
.score-max { color: var(--color-text-secondary); }
.score-detail { margin: 0; color: var(--color-text-secondary); font-size: var(--fs-sm); }
.evidence-layout { display: grid; gap: var(--space-4); margin-top: var(--space-4); }
@media (min-width: 1024px) {
  .evidence-layout { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; }
}
.answer-box { padding: var(--space-3) var(--space-4); border-radius: var(--radius-md); background: var(--color-surface-muted); }
.answer-tag { color: var(--color-text-secondary); font-size: var(--fs-2xs); font-weight: var(--fw-bold); }
.answer-text { margin: var(--space-1) 0 0; color: var(--color-text); font-size: var(--fs-md); line-height: 1.9; white-space: pre-wrap; word-break: keep-all; overflow-wrap: anywhere; }
.criteria { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; }
.criterion { padding: var(--space-3) 0; border-bottom: 1px solid var(--color-border); }
.criterion:first-child { padding-top: 0; }
.criterion:last-child { border-bottom: 0; }
.criterion-main { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
.criterion-name { font-size: var(--fs-md); font-weight: var(--fw-bold); }
.criterion-reason { margin: var(--space-1) 0 0; color: var(--color-text); font-size: var(--fs-md); line-height: 1.7; word-break: keep-all; }
.detail-line { margin: var(--space-1) 0 0; color: var(--color-text-secondary); font-size: var(--fs-sm); line-height: 1.7; word-break: keep-all; overflow-wrap: anywhere; }
.detail-line.muted { color: var(--color-text-secondary); }
.detail-label { margin-right: var(--space-2); color: var(--color-text); font-weight: var(--fw-bold); }
.na-line { color: var(--color-text-secondary); font-size: var(--fs-sm); line-height: 1.7; word-break: keep-all; }
.star { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); margin-top: var(--space-4); }
.star-title { color: var(--color-text); font-size: var(--fs-sm); font-weight: var(--fw-bold); }
.fix { margin-top: var(--space-4); padding: var(--space-3) var(--space-4); border-radius: var(--radius-md); background: var(--color-brand-subtle); }
.fix-line { margin: 0; color: var(--color-text); font-size: var(--fs-md); line-height: 1.8; word-break: keep-all; }
.fix-line + .fix-line { margin-top: var(--space-1); }
.fix-label { margin-right: var(--space-2); color: var(--color-brand-hover); font-weight: var(--fw-bold); }
.fix-note { margin: var(--space-1) 0 0; color: var(--color-text-secondary); font-size: var(--fs-sm); }
</style>
