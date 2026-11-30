<script setup>
// 1회차 ↔ 재도전 회차 비교: 점수(숫자·막대·글자), 기준별 변화(기호·글자), STAR 변화, 재도전 답변 근거, 아직 보완할 점
import { computed, ref } from 'vue'
import AppNotice from '../common/AppNotice.vue'
import { compareAttempts, CHANGE_LABEL, SMALL_CHANGE_POINTS } from '../../services/retryCompare.mjs'
import { splitByEvidence, mergeEvidenceRanges, rangeNumber } from '../../services/evaluationScore.mjs'
import { LEVEL_CLASS, STAR_LABELS, STAR_CLASS } from './levelStyle.js'

const props = defineProps({
  firstItem: { type: Object, required: true },
  secondItem: { type: Object, required: true },
  secondAnswer: { type: String, required: true },
  attempt: { type: Number, required: true },
  rubric: { type: Object, required: true },
  number: { type: Number, required: true }
})

const result = computed(() => compareAttempts(props.firstItem, props.secondItem, props.rubric))
const percent = part => (part.max ? Math.round((part.points / part.max) * 100) : 0)
const ranges = computed(() => mergeEvidenceRanges(props.secondAnswer, props.secondItem))
const parts = computed(() => splitByEvidence(props.secondAnswer, ranges.value))
// 이 질문에 적용되지 않는 기준(해당 없음)은 비교 목록에서 뺍니다.
const rows = computed(() => result.value.criteria.filter(row => row.change !== 'na'))
const signedDelta = computed(() => `${result.value.delta > 0 ? '+' : ''}${result.value.delta}점`)
const helpOpen = ref(false)
const helpId = `retry-help-${props.number}-${props.attempt}`
const tone = computed(() => (result.value.kind === 'improved' ? 'success' : 'info'))
const headline = computed(() => ({
  improved: '올랐어요',
  small: '변화 작음',
  notImproved: '오르지 않았어요',
  limited: '점수 비교 제한'
})[result.value.kind])
</script>

<template>
  <section class="compare" :aria-labelledby="`retry-compare-title-${number}-${attempt}`">
    <h2 :id="`retry-compare-title-${number}-${attempt}`" class="compare-title">1회차 → {{ attempt }}회차 비교</h2>

    <div class="score-compare">
      <div class="score-line">
        <span class="score-label">1회차</span>
        <span class="score-bar" aria-hidden="true"><span class="score-fill score-fill--first" :style="{ width: percent(result.first) + '%' }"></span></span>
        <strong class="score-value">{{ result.first.points }} / {{ result.first.max }}</strong>
      </div>
      <div class="score-line">
        <span class="score-label">{{ attempt }}회차</span>
        <span class="score-bar" aria-hidden="true"><span class="score-fill score-fill--second" :style="{ width: percent(result.second) + '%' }"></span></span>
        <strong class="score-value">{{ result.second.points }} / {{ result.second.max }}</strong>
      </div>
      <p class="delta">
        <strong v-if="result.kind !== 'limited'" class="delta-value">{{ signedDelta }}</strong>
        <span class="delta-kind">{{ headline }}</span>
        <span v-if="result.upCount || result.downCount" class="delta-count">· 기준 {{ result.upCount }}개 올라감<template v-if="result.downCount">, {{ result.downCount }}개 내려감</template></span>
      </p>
      <AppNotice :tone="tone" class="summary-notice">{{ result.summary }}</AppNotice>
      <button
        type="button"
        class="link-button"
        :aria-controls="helpId"
        :aria-expanded="helpOpen ? 'true' : 'false'"
        @click="helpOpen = !helpOpen"
      >이 점수 변화는 어떻게 읽나요?</button>
      <div v-show="helpOpen" :id="helpId" class="help">
        <p>문항 점수 차이가 ±{{ SMALL_CHANGE_POINTS }}점 이하면 "변화 작음"으로 표시해요. 같은 답변을 다시 평가해도 기준 판정이 조금 달라질 수 있기 때문이에요.</p>
        <p>±{{ SMALL_CHANGE_POINTS }}점 기준은 통계적으로 계산한 오차 범위가 아니라, 이 서비스가 정한 제안값이에요.</p>
        <p>기준별로는 수준이 오르고 새 답변에 그 기준의 근거 문장이 있을 때만 "올라감"으로 표시해요. 근거 없이 수준만 바뀌면 "판정만 달라짐"이에요.</p>
        <p>판단 보류가 있는 기준은 비교하지 않아요. 리포트의 기준 충족도 총점은 1회차 답변 기준 그대로예요.</p>
      </div>
    </div>

    <h3 class="sub-title">기준별 변화</h3>
    <ul class="change-list">
      <li v-for="row in rows" :key="row.id" :class="['change-row', `is-${row.change}`]">
        <span class="change-name">{{ row.name }}</span>
        <span class="change-levels">
          <span :class="['level-chip', LEVEL_CLASS[row.from]]">{{ row.from }}</span>
          <span class="arrow" aria-hidden="true">→</span>
          <span :class="['level-chip', LEVEL_CLASS[row.to]]">{{ row.to }}</span>
        </span>
        <span class="change-mark">
          <span aria-hidden="true">{{ CHANGE_LABEL[row.change].symbol }}</span>
          {{ CHANGE_LABEL[row.change].text }}<template v-if="row.levelOnly"> (판정만 달라짐)</template>
        </span>
        <p v-if="row.change === 'up' && row.evidence.length" class="change-detail">
          <span class="detail-label">바뀐 근거</span>
          <template v-for="evidence in row.evidence" :key="evidence.start">“{{ evidence.text }}” <span class="evidence-ref">[근거 {{ rangeNumber(ranges, evidence) }}]</span> </template>
        </p>
        <p v-else-if="row.change === 'down' && row.reason" class="change-detail"><span class="detail-label">이유</span>{{ row.reason }}</p>
      </li>
    </ul>

    <div v-if="result.star" class="star">
      <span class="star-title">STAR</span>
      <span v-for="part in result.star" :key="part.key" class="star-change">
        {{ STAR_LABELS[part.key] }}
        <span :class="['level-chip', STAR_CLASS[part.from]]">{{ part.from }}</span>
        <span aria-hidden="true">→</span>
        <span :class="['level-chip', STAR_CLASS[part.to]]">{{ part.to }}</span>
      </span>
    </div>

    <div class="answer">
      <span class="answer-tag">{{ attempt }}회차 답변</span>
      <p class="answer-text">
        <template v-for="(part, index) in parts" :key="index">
          <mark v-if="part.evidenceIndex !== null" class="evidence-mark">{{ part.text }}<span class="evidence-ref">[근거 {{ part.evidenceIndex + 1 }}]</span></mark>
          <template v-else>{{ part.text }}</template>
        </template>
      </p>
    </div>

    <div v-if="result.focus" class="focus">
      <p class="focus-line"><span class="focus-label">아직 보완할 점</span>{{ result.focus.name }} ({{ result.focus.level }})</p>
      <p v-if="result.focus.nextStep" class="focus-line">{{ result.focus.nextStep }}</p>
    </div>
    <p v-else class="focus-done">적용되는 기준이 모두 "좋음"이에요. 다른 문항도 연습해 보세요.</p>
  </section>
</template>

<style scoped src="../../styles/evaluation.css"></style>
<style scoped>
.compare { margin-top: var(--space-5); padding: var(--space-6); border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-surface); }
.compare-title { margin: 0; font-size: var(--fs-2xl); letter-spacing: -.5px; }
.score-compare { margin-top: var(--space-4); }
.score-line { display: grid; grid-template-columns: 4em minmax(0, 1fr) auto; align-items: center; gap: var(--space-3); margin-top: var(--space-2); }
.score-label { color: var(--color-text-secondary); font-size: var(--fs-sm); font-weight: var(--fw-semibold); }
.score-bar { height: var(--space-3); overflow: hidden; border-radius: var(--radius-pill); background: var(--color-surface-muted); }
.score-fill { display: block; height: 100%; border-radius: var(--radius-pill); }
.score-fill--first { background: var(--color-border-strong); }
.score-fill--second { background: var(--color-brand); }
.score-value { font-size: var(--fs-lg); }
.delta { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-1) var(--space-2); margin: var(--space-4) 0 var(--space-2); }
.delta-value { color: var(--color-brand-hover); font-size: var(--fs-3xl); }
.delta-kind { color: var(--color-text); font-size: var(--fs-base); font-weight: var(--fw-bold); }
.delta-count { color: var(--color-text-secondary); font-size: var(--fs-sm); }
.summary-notice { font-size: var(--fs-sm); }
.help { margin-top: var(--space-2); padding: var(--space-3) var(--space-4); border-radius: var(--radius-md); background: var(--color-bg); }
.help p { margin: 0; color: var(--color-text-secondary); font-size: var(--fs-sm); line-height: 1.8; word-break: keep-all; }
.help p + p { margin-top: var(--space-1); }
.sub-title { margin: var(--space-5) 0 var(--space-2); font-size: var(--fs-md); }
.change-list { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; }
.change-row { display: grid; grid-template-columns: 7.5em auto minmax(0, 1fr); align-items: center; gap: var(--space-1) var(--space-3); padding: var(--space-2) 0; border-bottom: 1px solid var(--color-border); }
.change-row:last-child { border-bottom: 0; }
.change-name { font-size: var(--fs-sm); font-weight: var(--fw-bold); }
.change-levels { display: inline-flex; flex-wrap: wrap; align-items: center; gap: var(--space-1); }
.arrow { color: var(--color-text-muted); }
.change-mark { color: var(--color-text-secondary); font-size: var(--fs-sm); font-weight: var(--fw-bold); }
.is-up .change-mark { color: var(--color-success); }
.is-down .change-mark { color: var(--color-error); }
.is-na .change-name, .is-na .change-mark { color: var(--color-text-muted); }
.change-detail { grid-column: 1 / -1; margin: 0; color: var(--color-text-secondary); font-size: var(--fs-sm); line-height: 1.7; word-break: keep-all; overflow-wrap: anywhere; }
.detail-label { margin-right: var(--space-2); color: var(--color-text); font-weight: var(--fw-bold); }
.star { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-4); margin-top: var(--space-4); color: var(--color-text-secondary); font-size: var(--fs-sm); }
.star-title { color: var(--color-text); font-weight: var(--fw-bold); }
.star-change { display: inline-flex; align-items: center; gap: var(--space-1); }
.answer { margin-top: var(--space-4); padding: var(--space-3) var(--space-4); border-radius: var(--radius-md); background: var(--color-surface-muted); }
.answer-tag { color: var(--color-text-secondary); font-size: var(--fs-2xs); font-weight: var(--fw-bold); }
.answer-text { max-width: 45em; margin: var(--space-1) 0 0; color: var(--color-text-secondary); font-size: var(--fs-md); line-height: 1.9; white-space: pre-wrap; word-break: keep-all; overflow-wrap: anywhere; }
.focus { margin-top: var(--space-4); padding: var(--space-3) var(--space-4); border-radius: var(--radius-md); background: var(--color-brand-subtle); }
.focus-line { margin: 0; color: var(--color-text); font-size: var(--fs-sm); line-height: 1.8; word-break: keep-all; }
.focus-label { margin-right: var(--space-2); color: var(--color-brand-hover); font-weight: var(--fw-bold); }
.focus-done { margin: var(--space-4) 0 0; color: var(--color-text-secondary); font-size: var(--fs-sm); }
@media (max-width: 600px) {
  .compare { padding: var(--space-4); }
  .change-row { grid-template-columns: minmax(0, 1fr) auto; }
  .change-levels { grid-column: 1 / -1; grid-row: 2; }
  .delta-value { font-size: var(--fs-2xl); }
}
</style>
