<script setup>
// 루브릭 평가 요약: 기준 충족도(공식 공개) · 기준별 분포 · 대표 강점 · 먼저 보완할 점
import { computed, ref } from 'vue'
import AppButton from '../common/AppButton.vue'
import AppNotice from '../common/AppNotice.vue'
import { scoreTotal, criteriaDistribution, pickHighlights } from '../../services/evaluationScore.mjs'
import { pad } from './levelStyle.js'

const props = defineProps({
  state: { type: String, required: true }, // 'loading' | 'ok' | 'error'
  evaluation: { type: Object, default: null },
  rubric: { type: Object, required: true },
  errorMessage: { type: String, default: '' },
  // 재도전 요약 (W4): [{ number, first: '3 / 10', latest: '9 / 10', label: '+6점' }]
  retrySummary: { type: Array, default: () => [] },
  // 다시 답하기를 할 수 있는 문항 번호 목록
  practiceNumbers: { type: Array, default: () => [] }
})
const emit = defineEmits(['retry', 'open-guide', 'open-reliability', 'focus-question', 'practice'])

const total = computed(() => (props.evaluation ? scoreTotal(props.evaluation.items, props.rubric) : null))
const distribution = computed(() => (props.evaluation ? criteriaDistribution(props.evaluation.items, props.rubric) : []))
const highlights = computed(() => (props.evaluation ? pickHighlights(props.evaluation.items, props.rubric) : { strength: null, fix: null }))
const failedCount = computed(() => (props.evaluation?.items || []).filter(item => item.status === 'failed').length)
const formulaOpen = ref(false)

const SEGMENTS = [
  { level: '좋음', className: 'seg-good' },
  { level: '보통', className: 'seg-fair' },
  { level: '보완 필요', className: 'seg-weak' },
  { level: '판단 보류', className: 'seg-undetermined' }
]
const rowTotal = row => SEGMENTS.reduce((sum, seg) => sum + row.counts[seg.level], 0)
const rowText = row => SEGMENTS.filter(seg => row.counts[seg.level]).map(seg => `${seg.level} ${row.counts[seg.level]}`).join(' · ') || '해당 문항 없음'
</script>

<template>
  <section class="eval-summary" aria-labelledby="eval-summary-title">
    <div class="summary-head">
      <div>
        <h2 id="eval-summary-title" class="summary-title">답변 기준 충족도</h2>
        <p class="beta-note">{{ rubric.status }} · 합격 가능성과 무관한 연습용 지표예요.</p>
      </div>
      <div class="head-links">
        <button type="button" class="link-button" @click="emit('open-guide')">평가 기준 보기</button>
        <button type="button" class="link-button" aria-haspopup="dialog" @click="emit('open-reliability')">이 평가는 얼마나 믿을 수 있나요?</button>
      </div>
    </div>

    <!-- 평가 중 -->
    <div v-if="state === 'loading'" class="summary-loading" role="status" aria-live="polite">
      <span class="spinner" aria-hidden="true"></span>
      <div>
        <strong>답변별 평가를 만들고 있어요</strong>
        <p>보통 10~30초 걸려요. 그동안 아래 종합 평가를 먼저 읽어 보세요.</p>
      </div>
    </div>

    <!-- 전체 실패 -->
    <div v-else-if="state === 'error'" class="summary-error">
      <AppNotice tone="error">{{ errorMessage || '답변별 평가를 만들지 못했어요.' }} 아래 질문·답변 기록과 종합 평가는 그대로 볼 수 있어요.</AppNotice>
      <AppButton variant="secondary" size="sm" @click="emit('retry')">다시 평가하기</AppButton>
    </div>

    <template v-else-if="state === 'ok' && total">
      <div class="score-row">
        <p class="score">
          <strong>{{ total.score ?? '—' }}</strong><span class="score-max"> / 100</span>
        </p>
        <div class="score-side">
          <p class="score-caption">판정된 기준 {{ total.judged }}개<template v-if="total.undetermined"> · 판단 보류 {{ total.undetermined }}개는 제외</template></p>
          <button
            type="button"
            class="link-button"
            aria-controls="eval-formula"
            :aria-expanded="formulaOpen ? 'true' : 'false'"
            @click="formulaOpen = !formulaOpen"
          >어떻게 계산하나요?</button>
        </div>
      </div>
      <div v-show="formulaOpen" id="eval-formula" class="formula">
        <p>{{ rubric.scoreFormula.total }}</p>
        <p>좋음 2점 · 보통 1점 · 보완 필요 0점. {{ rubric.scoreFormula.excluded }}</p>
        <p>이번 결과: {{ total.points }}점 ÷ {{ total.max }}점 × 100 = {{ total.score }}</p>
        <p>총점은 AI가 매기지 않고, 기준별 판정에서 위 공식으로 계산해요.</p>
      </div>
      <AppNotice v-if="total.lowConfidence" tone="info" class="summary-notice">답변이 짧아 판단 보류가 많아요. 이 총점은 신뢰도가 낮아요.</AppNotice>
      <AppNotice v-if="failedCount" tone="error" class="summary-notice">{{ failedCount }}개 문항은 평가를 만들지 못했어요. 아래 해당 문항에서 다시 평가할 수 있어요.</AppNotice>

      <div class="highlights">
        <div v-if="highlights.strength" class="highlight">
          <span class="highlight-label">대표 강점</span>
          <p class="highlight-text">질문 {{ pad(highlights.strength.number) }} · {{ highlights.strength.criterionName }}</p>
          <p v-if="highlights.strength.quote" class="highlight-quote">“{{ highlights.strength.quote }}”</p>
          <button type="button" class="link-button" @click="emit('focus-question', highlights.strength.number)">이 문항 보기</button>
        </div>
        <div v-if="highlights.fix" class="highlight highlight--fix">
          <span class="highlight-label">먼저 보완할 점</span>
          <p class="highlight-text">질문 {{ pad(highlights.fix.number) }} · {{ highlights.fix.criterionName }}</p>
          <p v-if="highlights.fix.reason" class="highlight-quote">{{ highlights.fix.reason }}</p>
          <span class="highlight-actions">
            <button type="button" class="link-button" @click="emit('focus-question', highlights.fix.number)">이 문항 보기</button>
            <button v-if="practiceNumbers.includes(highlights.fix.number)" type="button" class="link-button" @click="emit('practice', highlights.fix.number)">다시 답해 보기</button>
          </span>
        </div>
      </div>

      <div v-if="retrySummary.length" class="retry-summary">
        <p class="retry-line"><strong>재도전 {{ retrySummary.length }}문항</strong> · <template v-for="(entry, index) in retrySummary" :key="entry.number">{{ index ? ', ' : '' }}질문 {{ pad(entry.number) }} {{ entry.first }} → {{ entry.latest }} ({{ entry.label }})</template></p>
        <p class="beta-note">위 기준 충족도는 1회차 답변 기준이에요. 재도전 결과는 따로 표시해요.</p>
      </div>

      <div class="distribution" aria-label="기준별 판정 분포">
        <h3 class="distribution-title">기준별 판정</h3>
        <ul class="dist-list">
          <li v-for="row in distribution" :key="row.id" class="dist-row">
            <span class="dist-name">{{ row.name }}</span>
            <span class="dist-bar" aria-hidden="true">
              <template v-for="seg in SEGMENTS" :key="seg.level">
                <span v-if="row.counts[seg.level]" :class="['dist-seg', seg.className]" :style="{ flexGrow: row.counts[seg.level] }"></span>
              </template>
              <span v-if="!rowTotal(row)" class="dist-seg seg-empty"></span>
            </span>
            <span class="dist-text">{{ rowText(row) }}</span>
          </li>
        </ul>
      </div>
    </template>
  </section>
</template>

<style scoped src="../../styles/evaluation.css"></style>
<style scoped>
.eval-summary {
  padding: var(--space-6) var(--space-8);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
}
.summary-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: var(--space-2) var(--space-4); }
.summary-title { margin: 0; font-size: var(--fs-2xl); letter-spacing: -.5px; }
.summary-head .beta-note { margin: var(--space-1) 0 0; }
.head-links { display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-4); }

.summary-loading { display: flex; align-items: center; gap: var(--space-3); margin-top: var(--space-5); }
.summary-loading strong { font-size: var(--fs-md); }
.summary-loading p { margin: var(--space-1) 0 0; color: var(--color-text-secondary); font-size: var(--fs-sm); }
.spinner {
  flex: 0 0 auto;
  width: var(--space-5);
  height: var(--space-5);
  border: 3px solid var(--color-brand-border);
  border-top-color: var(--color-brand);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }

.summary-error { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); margin-top: var(--space-4); }

.score-row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: var(--space-2) var(--space-5); margin-top: var(--space-4); }
.score { margin: 0; line-height: 1; }
.score strong { color: var(--color-brand-hover); font-size: var(--fs-5xl); font-weight: var(--fw-bold); letter-spacing: -1px; }
.score-max { color: var(--color-text-secondary); font-size: var(--fs-lg); font-weight: var(--fw-semibold); }
.score-side { display: grid; gap: var(--space-1); padding-bottom: var(--space-1); }
.score-caption { margin: 0; color: var(--color-text-secondary); font-size: var(--fs-sm); }
.formula {
  margin-top: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-bg);
}
.formula p { margin: 0; color: var(--color-text-secondary); font-size: var(--fs-sm); line-height: 1.8; word-break: keep-all; }
.summary-notice { margin-top: var(--space-3); }

.highlights { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-3); margin-top: var(--space-5); }
.highlight { padding: var(--space-4); border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-bg); }
.highlight--fix { border-color: var(--color-brand-border); background: var(--color-brand-subtle); }
.highlight-label { color: var(--color-brand-hover); font-size: var(--fs-xs); font-weight: var(--fw-bold); }
.highlight-text { margin: var(--space-1) 0 0; color: var(--color-text); font-size: var(--fs-md); font-weight: var(--fw-bold); }
.highlight-quote { margin: var(--space-1) 0 var(--space-2); color: var(--color-text-secondary); font-size: var(--fs-sm); line-height: 1.7; word-break: keep-all; overflow-wrap: anywhere; }

.distribution { margin-top: var(--space-5); }
.highlight-actions { display: inline-flex; flex-wrap: wrap; gap: var(--space-3); }
.retry-summary { margin-top: var(--space-4); padding: var(--space-3) var(--space-4); border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.retry-line { margin: 0; color: var(--color-text-secondary); font-size: var(--fs-sm); line-height: 1.7; word-break: keep-all; }
.retry-line strong { color: var(--color-text); }
.retry-summary .beta-note { margin: var(--space-1) 0 0; }
.distribution-title { margin: 0 0 var(--space-2); font-size: var(--fs-md); }
.dist-list { display: grid; gap: var(--space-2); margin: 0; padding: 0; list-style: none; }
.dist-row { display: grid; grid-template-columns: 7.5em minmax(0, 1fr) minmax(0, 1.4fr); align-items: center; gap: var(--space-3); }
.dist-name { font-size: var(--fs-sm); font-weight: var(--fw-semibold); }
.dist-bar { display: flex; gap: 2px; height: var(--space-2); overflow: hidden; border-radius: var(--radius-pill); background: var(--color-surface-muted); }
.dist-seg { flex: 1 1 0; min-width: var(--space-1); }
.seg-good { background: var(--color-success); }
.seg-fair { background: var(--color-warning-dot); }
.seg-weak { background: var(--color-error); }
.seg-undetermined { background: var(--color-border-strong); }
.seg-empty { background: transparent; }
.dist-text { color: var(--color-text-secondary); font-size: var(--fs-xs); word-break: keep-all; }

@media (max-width: 600px) {
  .eval-summary { padding: var(--space-5); }
  .highlights { grid-template-columns: minmax(0, 1fr); }
  .dist-row { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .dist-text { grid-column: 1 / -1; }
  .score strong { font-size: var(--fs-4xl); }
}
</style>
