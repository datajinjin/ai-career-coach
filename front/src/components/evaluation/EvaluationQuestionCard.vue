<script setup>
// 문항별 루브릭 평가 카드: 질문 · 근거 표시가 들어간 답변 · 기준별 판정 · STAR · 먼저 고칠 점 · 빈칸 템플릿
import { computed, ref } from 'vue'
import AppButton from '../common/AppButton.vue'
import AppNotice from '../common/AppNotice.vue'
import { scoreQuestion, evidenceMatches, splitByEvidence, mergeEvidenceRanges, rangeNumber } from '../../services/evaluationScore.mjs'
import { LEVEL_CLASS, STAR_LABELS, STAR_CLASS, pad } from './levelStyle.js'

const props = defineProps({
  item: { type: Object, required: true },
  record: { type: Object, required: true }, // { number, stage, question, answer }
  rubric: { type: Object, required: true },
  spotlight: { type: Boolean, default: false },
  retrying: { type: Boolean, default: false },
  headingLevel: { type: Number, default: 3 },
  // 재도전 정보 (W4): { state: 'allowed' | 'limit' | 'demoOther' | 'demoUsed', remaining, latest: { attempt, points, max, label } | null }
  practice: { type: Object, default: null },
  // 채용공고 정보 { basis: { value } | null, linked: { name, quote, source } | null } (선택)
  job: { type: Object, default: null }
})
const emit = defineEmits(['retry', 'practice', 'practice-history'])

const answer = computed(() => props.record.answer || '')
const isDone = computed(() => props.item.status === 'done')
const score = computed(() => (isDone.value && !props.item.excluded ? scoreQuestion(props.item, props.rubric) : null))

// 겹치거나 포함되는 근거는 하나의 표시 구간으로 합쳐 번호를 붙입니다. (evaluationScore.mjs)
const evidenceRanges = computed(() => mergeEvidenceRanges(answer.value, props.item))
const evidenceNumber = evidence => rangeNumber(evidenceRanges.value, evidence)
const answerParts = computed(() => splitByEvidence(answer.value, evidenceRanges.value))

const criteriaRows = computed(() => (props.item.criteria || []).map(criterion => {
  const definition = props.rubric.criteria.find(item => item.id === criterion.id) || { name: criterion.id, anchors: {} }
  return {
    ...criterion,
    name: definition.name,
    anchor: definition.anchors?.[criterion.level] || '',
    evidence: (criterion.evidence || []).filter(e => evidenceMatches(answer.value, e))
  }
}))

const opened = ref(new Set())
function toggle(id) {
  const next = new Set(opened.value)
  next.has(id) ? next.delete(id) : next.add(id)
  opened.value = next
}
const detailId = id => `eval-q${props.item.number}-${id}`
</script>

<template>
  <article :id="`eval-question-${item.number}`" :class="['eval-card', { 'is-spotlight': spotlight }]" tabindex="-1">
    <header class="eval-head">
      <p class="eval-meta">
        <span v-if="spotlight" class="spotlight-badge">먼저 볼 문항</span>
        <component :is="`h${headingLevel}`" class="eval-number">질문 {{ pad(item.number) }}</component>
        <span v-if="record.stage" class="eval-stage">{{ record.stage }}</span>
      </p>
      <p v-if="score && score.max" class="eval-score">문항 점수 <strong>{{ score.points }} / {{ score.max }}</strong></p>
      <p v-else-if="isDone && item.excluded" class="eval-score muted">평가 제외</p>
    </header>

    <p class="eval-question">{{ record.question }}</p>
    <div v-if="job" class="job-lines">
      <p v-if="job.basis" class="job-line">
        <span class="job-label">질문 근거</span>
        <template v-if="job.basis.value?.source === 'posting'">공고 역량 {{ job.basis.value.competencyName }} · “{{ job.basis.value.text }}”</template>
        <template v-else-if="job.basis.value?.source === 'user'">직접 입력한 역량 {{ job.basis.value.competencyName }}</template>
        <template v-else>이 질문의 공고 근거는 확인하지 못했어요.</template>
      </p>
      <p v-if="job.linked" class="job-line">
        <span class="job-label">연결된 공고 역량</span>{{ job.linked.name }}<template v-if="job.linked.quote"> · 공고 근거 “{{ job.linked.quote }}”</template><template v-else> (직접 입력)</template>
        <span class="job-note">판정에는 쓰지 않는 참고 표시예요.</span>
      </p>
    </div>

    <div class="eval-answer">
      <span class="answer-tag">내 답변</span>
      <p class="answer-text">
        <template v-for="(part, index) in answerParts" :key="index">
          <mark v-if="part.evidenceIndex !== null" class="evidence-mark">{{ part.text }}<span class="evidence-ref">[근거 {{ part.evidenceIndex + 1 }}]</span></mark>
          <template v-else>{{ part.text }}</template>
        </template>
      </p>
    </div>

    <!-- 평가 실패 -->
    <div v-if="item.status === 'failed'" class="eval-failed">
      <AppNotice tone="error">{{ item.message || '이 문항 평가를 만들지 못했어요.' }}</AppNotice>
      <AppButton variant="secondary" size="sm" :loading="retrying" :disabled="retrying" @click="emit('retry', item.number)">
        {{ retrying ? '다시 평가하는 중' : '이 문항 다시 평가하기' }}
      </AppButton>
    </div>

    <!-- 평가 제외 (아이스브레이킹) -->
    <p v-else-if="item.excluded" class="eval-excluded">긴장을 푸는 질문이라 평가하지 않아요.</p>

    <template v-else>
      <ul class="criteria" aria-label="기준별 평가">
        <li v-for="row in criteriaRows" :key="row.id" :class="['criterion', { 'is-na': row.level === '해당 없음' }]">
          <div class="criterion-main">
            <span class="criterion-name">{{ row.name }}</span>
            <span :class="['level-chip', LEVEL_CLASS[row.level]]">{{ row.level }}</span>
            <span class="criterion-reason">{{ row.level === '해당 없음' ? '이 질문에는 적용하지 않아요.' : row.reason }}</span>
            <button
              v-if="row.level !== '해당 없음'"
              type="button"
              class="detail-toggle"
              :aria-expanded="opened.has(row.id) ? 'true' : 'false'"
              :aria-controls="detailId(row.id)"
              @click="toggle(row.id)"
            >{{ opened.has(row.id) ? '근거 접기' : '근거 보기' }}</button>
          </div>
          <div v-if="row.level !== '해당 없음'" v-show="opened.has(row.id)" :id="detailId(row.id)" class="criterion-detail">
            <p v-for="evidence in row.evidence" :key="evidence.start" class="detail-line">
              <span class="detail-label">[근거 {{ evidenceNumber(evidence) }}]</span> “{{ evidence.text }}”
            </p>
            <p v-if="row.missing && row.missing.length" class="detail-line">
              <span class="detail-label">빠진 요소</span> {{ row.missing.join(', ') }}
            </p>
            <p v-if="!row.evidence.length && !(row.missing && row.missing.length)" class="detail-line muted">답변에서 근거 문장을 확인하지 못했어요.</p>
            <p v-if="row.anchor" class="detail-line">
              <span class="detail-label">기준 문장 ({{ row.level }})</span> {{ row.anchor }}
            </p>
            <p v-if="row.nextStep" class="detail-line">
              <span class="detail-label">한 단계 올리려면</span> {{ row.nextStep }}
            </p>
          </div>
        </li>
      </ul>

      <div v-if="item.star" class="star" aria-label="STAR 점검">
        <span class="star-title">STAR 점검</span>
        <span v-for="(label, key) in STAR_LABELS" :key="key" :class="['level-chip', STAR_CLASS[item.star[key]?.state] || 'level-weak']">
          {{ label }} {{ item.star[key]?.state || '없음' }}
        </span>
      </div>

      <div v-if="item.oneFix || item.rewriteTemplate" class="fix">
        <p v-if="item.oneFix" class="fix-line"><span class="fix-label">먼저 고칠 한 가지</span>{{ item.oneFix }}</p>
        <p v-if="item.rewriteTemplate" class="fix-line">
          <span class="fix-label">고쳐 말해 보기</span>{{ item.rewriteTemplate }}
        </p>
        <p v-if="item.rewriteTemplate" class="fix-note">[ ] 칸은 직접 겪은 사실로만 채워 주세요. AI가 대신 채우지 않아요.</p>
      </div>

      <!-- 재도전 (W4) -->
      <div v-if="practice" class="practice">
        <p v-if="practice.latest" class="practice-status">
          <strong>재도전 {{ practice.latest.attempt }}회차 {{ practice.latest.points }} / {{ practice.latest.max }}</strong>
          · 1회차 {{ score ? `${score.points} / ${score.max}` : '' }}에서 {{ practice.latest.label }}
          <button type="button" class="link-button" @click="emit('practice-history', item.number)">재도전 기록 보기</button>
        </p>
        <div class="practice-actions">
          <AppButton
            v-if="practice.state === 'allowed'"
            :variant="spotlight ? 'primary' : 'secondary'"
            size="sm"
            @click="emit('practice', item.number)"
          >
            이 질문 다시 답하기
            <template #trailing>↗</template>
          </AppButton>
          <AppButton v-else variant="secondary" size="sm" disabled>이 질문 다시 답하기</AppButton>
          <span class="practice-note">
            <template v-if="practice.state === 'allowed'">남은 재도전 {{ practice.remaining }}회</template>
            <template v-else-if="practice.state === 'limit'">이 문항은 재도전을 모두 사용했어요(3회). 다른 문항을 연습해 보세요.</template>
            <template v-else-if="practice.state === 'demoOther'">데모에서는 먼저 볼 문항(4번)으로 재도전을 체험할 수 있어요.</template>
            <template v-else-if="practice.state === 'demoUsed'">데모에서는 재도전을 한 번까지 체험할 수 있어요.</template>
          </span>
        </div>
      </div>
    </template>
  </article>
</template>

<style scoped src="../../styles/evaluation.css"></style>
<style scoped>
.job-lines { display: grid; gap: var(--space-1); margin-top: var(--space-2); }
.job-line { margin: 0; color: var(--color-text-secondary); font-size: var(--fs-sm); line-height: 1.7; word-break: keep-all; overflow-wrap: anywhere; }
.job-label { margin-right: var(--space-2); color: var(--color-brand-hover); font-weight: var(--fw-bold); }
.job-note { margin-left: var(--space-2); color: var(--color-text-secondary); font-size: var(--fs-xs); }
.eval-card {
  padding: var(--space-5) var(--space-6);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  scroll-margin-top: var(--space-6);
}
.eval-card:focus { outline: none; }
.eval-card:focus-visible { box-shadow: var(--focus-ring); }
.eval-card.is-spotlight { border: 2px solid var(--color-brand); box-shadow: var(--shadow-sm); }
.eval-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2) var(--space-4);
}
.eval-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2); margin: 0; }
.spotlight-badge {
  padding: 1px var(--space-2);
  border-radius: var(--radius-pill);
  background: var(--color-brand);
  color: var(--color-text-on-dark);
  font-size: var(--fs-xs);
  font-weight: var(--fw-bold);
}
.eval-number { margin: 0; color: var(--color-brand-hover); font-size: var(--fs-md); font-weight: var(--fw-bold); }
.eval-stage { color: var(--color-text-muted); font-size: var(--fs-xs); }
.eval-score { margin: 0; color: var(--color-text-secondary); font-size: var(--fs-sm); }
.eval-score strong { color: var(--color-text); font-size: var(--fs-lg); }
.eval-score.muted { color: var(--color-text-muted); }
.eval-question {
  max-width: 45em;
  margin: var(--space-2) 0 0;
  font-size: var(--fs-md);
  font-weight: var(--fw-semibold);
  line-height: 1.8;
  word-break: keep-all;
  overflow-wrap: anywhere;
}
.eval-answer {
  margin-top: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-surface-muted);
}
.answer-tag { color: var(--color-text-secondary); font-size: var(--fs-2xs); font-weight: var(--fw-bold); }
.answer-text {
  max-width: 45em;
  margin: var(--space-1) 0 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-md);
  line-height: 1.9;
  white-space: pre-wrap;
  word-break: keep-all;
  overflow-wrap: anywhere;
}
.eval-failed { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); margin-top: var(--space-4); }
.eval-excluded { margin: var(--space-3) 0 0; color: var(--color-text-muted); font-size: var(--fs-sm); }

.criteria { display: grid; gap: var(--space-2); margin: var(--space-4) 0 0; padding: 0; list-style: none; }
.criterion { padding: var(--space-2) 0; border-bottom: 1px solid var(--color-border); }
.criterion:last-child { border-bottom: 0; }
.criterion-main {
  display: grid;
  grid-template-columns: 7.5em auto minmax(0, 1fr) auto;
  align-items: baseline;
  gap: var(--space-1) var(--space-3);
}
.criterion-name { color: var(--color-text); font-size: var(--fs-sm); font-weight: var(--fw-bold); }
.criterion-reason { color: var(--color-text-secondary); font-size: var(--fs-sm); line-height: 1.7; word-break: keep-all; }
.criterion.is-na .criterion-name,
.criterion.is-na .criterion-reason { color: var(--color-text-muted); }
.detail-toggle {
  padding: 2px var(--space-2);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-size: var(--fs-xs);
  font-weight: var(--fw-semibold);
  white-space: nowrap;
  cursor: pointer;
}
.detail-toggle:hover { border-color: var(--color-border-emphasis); }
.detail-toggle:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.criterion-detail {
  margin: var(--space-2) 0 var(--space-1);
  padding: var(--space-3) var(--space-4);
  border-left: 3px solid var(--color-brand-border);
  background: var(--color-bg);
}
.detail-line { margin: 0; color: var(--color-text-secondary); font-size: var(--fs-sm); line-height: 1.8; word-break: keep-all; overflow-wrap: anywhere; }
.detail-line + .detail-line { margin-top: var(--space-1); }
.detail-line.muted { color: var(--color-text-muted); }
.detail-label { margin-right: var(--space-2); color: var(--color-text); font-weight: var(--fw-bold); }

.star {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-4);
  margin-top: var(--space-4);
  color: var(--color-text-secondary);
  font-size: var(--fs-sm);
}
.star-title { color: var(--color-text); font-weight: var(--fw-bold); }

.fix {
  margin-top: var(--space-4);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-brand-subtle);
}
.fix-line { margin: 0; color: var(--color-text); font-size: var(--fs-sm); line-height: 1.8; word-break: keep-all; overflow-wrap: anywhere; }
.fix-line + .fix-line { margin-top: var(--space-1); }
.fix-label { display: inline-block; margin-right: var(--space-2); color: var(--color-brand-hover); font-weight: var(--fw-bold); }
.fix-note { margin: var(--space-2) 0 0; color: var(--color-text-secondary); font-size: var(--fs-xs); line-height: 1.6; }

.practice { margin-top: var(--space-4); padding-top: var(--space-4); border-top: 1px solid var(--color-border); }
.practice-status { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-1) var(--space-2); margin: 0 0 var(--space-3); color: var(--color-text-secondary); font-size: var(--fs-sm); line-height: 1.7; }
.practice-status strong { color: var(--color-text); }
.practice-actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-3); }
.practice-note { color: var(--color-text-secondary); font-size: var(--fs-xs); line-height: 1.6; word-break: keep-all; }

@media (max-width: 600px) {
  .eval-card { padding: var(--space-4); }
  .criterion-main { grid-template-columns: auto minmax(0, 1fr); }
  .criterion-name { grid-column: 1; }
  .criterion-main .level-chip { grid-column: 2; justify-self: start; }
  .criterion-reason { grid-column: 1 / -1; }
  .detail-toggle { grid-column: 1 / -1; justify-self: start; }
}
</style>
