<script setup>
// 같은 질문에 다시 답하기 (W4): 직전 회차 보완점 → 새 답변 입력 → 1문항 평가 → 1회차와 비교
// 평가는 기존 /api/interview/evaluate에 이 문항 하나만 보냅니다. (데모에서는 샘플 응답기)
import { computed, nextTick, onMounted, ref } from 'vue'
import AppButton from '../common/AppButton.vue'
import AppNotice from '../common/AppNotice.vue'
import AppDemoBanner from '../common/AppDemoBanner.vue'
import RetryComparison from './RetryComparison.vue'
import { requestEvaluation } from '../../services/interviewEvaluation.js'
import { saveRetryAttempt } from '../../services/interviewRetry.js'
import { attemptsFor, remainingRetries, MAX_RETRIES } from '../../services/retryStore.mjs'
import { isNearDuplicate } from '../../services/retryCompare.mjs'
import { scoreQuestion } from '../../services/evaluationScore.mjs'
import { LEVEL_CLASS, pad } from './levelStyle.js'

const MIN_LENGTH = 30
const MAX_LENGTH = 2000

const props = defineProps({
  record: { type: Object, required: true }, // 1회차 { number, stage, question, answer }
  firstItem: { type: Object, required: true }, // 1회차 평가
  store: { type: Object, required: true }, // 재도전 기록
  settings: { type: Object, required: true },
  rubric: { type: Object, required: true },
  // 데모: 샘플 답변(읽기 전용)과 체험 가능 여부
  demo: { type: Boolean, default: false },
  demoAnswer: { type: String, default: '' },
  startWithHistory: { type: Boolean, default: false }
})
const emit = defineEmits(['close', 'saved'])

const attempts = computed(() => attemptsFor(props.store, props.record.number))
const remaining = computed(() => remainingRetries(props.store, props.record.number))
const latest = computed(() => attempts.value[attempts.value.length - 1] || null)
// 보완점은 직전 회차(없으면 1회차) 평가에서 가져옵니다.
const previousItem = computed(() => latest.value?.item || props.firstItem)
const previousAnswer = computed(() => latest.value?.answer || props.record.answer)
const previousAttempt = computed(() => latest.value?.attempt || 1)
const nextAttempt = computed(() => attempts.value.length + 2)
const canSubmitMore = computed(() => remaining.value > 0 && (!props.demo || Boolean(props.demoAnswer)))

const answer = ref(props.demo ? props.demoAnswer : '')
const loading = ref(false)
const errorMessage = ref('')
const showPrevious = ref(false)
// 'input' | 'compare'
const view = ref(props.startWithHistory && latest.value ? 'compare' : 'input')
const comparedAttempt = ref(props.startWithHistory ? latest.value : null)
const headingRef = ref(null)

const hints = computed(() => (previousItem.value.criteria || [])
  .filter(criterion => criterion.level === '보완 필요' || criterion.level === '보통')
  .sort((a, b) => (a.level === '보완 필요' ? 0 : 1) - (b.level === '보완 필요' ? 0 : 1))
  .map(criterion => ({ ...criterion, name: props.rubric.criteria.find(item => item.id === criterion.id)?.name || criterion.id })))
const previousScore = computed(() => scoreQuestion(previousItem.value, props.rubric))

function loadPrevious() {
  answer.value = previousAnswer.value
  errorMessage.value = ''
}

function validate() {
  const value = answer.value.trim()
  if (value.length < MIN_LENGTH) return `답변을 ${MIN_LENGTH}자 이상 써 주세요.`
  if (value.length > MAX_LENGTH) return `답변은 ${MAX_LENGTH.toLocaleString('ko-KR')}자까지 쓸 수 있어요.`
  if (isNearDuplicate(value, previousAnswer.value) || isNearDuplicate(value, props.record.answer)) {
    return '이전 답변과 거의 같아요. 보완할 점을 반영해 고친 뒤 제출해 주세요.'
  }
  return ''
}

async function submit() {
  if (loading.value || !canSubmitMore.value) return
  const problem = validate()
  if (problem) {
    errorMessage.value = problem
    return
  }
  loading.value = true
  errorMessage.value = ''
  try {
    const value = answer.value.trim()
    const result = await requestEvaluation(props.settings, [{
      number: props.record.number,
      stage: props.record.stage,
      question: props.record.question,
      answer: value
    }])
    const item = result.status === 'ok' ? result.evaluation.items.find(entry => entry.number === props.record.number) : null
    if (!item || item.status !== 'done') {
      // 실패는 재도전 횟수로 세지 않습니다. 입력한 답변은 그대로 둡니다.
      errorMessage.value = (result.status === 'error' && result.message) || '평가를 만들지 못했어요. 입력한 답변은 그대로 있어요. 다시 시도해 주세요.'
      return
    }
    const next = saveRetryAttempt(props.store, props.record.number, value, item)
    if (!next) {
      errorMessage.value = '이 문항은 재도전을 모두 사용했어요.'
      return
    }
    emit('saved', next)
    comparedAttempt.value = attemptsFor(next, props.record.number).slice(-1)[0]
    view.value = 'compare'
    await nextTick()
    headingRef.value?.focus()
  } finally {
    loading.value = false
  }
}

async function again() {
  view.value = 'input'
  answer.value = props.demo ? props.demoAnswer : ''
  errorMessage.value = ''
  await nextTick()
  headingRef.value?.focus()
}

onMounted(() => {
  nextTick(() => headingRef.value?.focus())
})
</script>

<template>
  <div class="practice-window">
    <AppDemoBanner v-if="demo" current="retry" />
    <div class="practice-container">
      <header class="practice-head">
        <button type="button" class="back" @click="emit('close')">← 리포트로</button>
        <p class="kicker">질문 {{ pad(record.number) }}<template v-if="record.stage"> · {{ record.stage }}</template> · 재도전 {{ attempts.length }}/{{ MAX_RETRIES }}회</p>
        <h1 ref="headingRef" tabindex="-1" class="title">{{ view === 'compare' ? '다시 답한 결과' : '같은 질문에 다시 답하기' }}</h1>
        <p class="question">{{ record.question }}</p>
      </header>

      <template v-if="view === 'input'">
        <section class="card hints" aria-labelledby="retry-hints-title">
          <h2 id="retry-hints-title" class="card-title">{{ previousAttempt }}회차에서 보완할 점 <span class="card-sub">문항 점수 {{ previousScore.points }} / {{ previousScore.max }}</span></h2>
          <ul v-if="hints.length" class="hint-list">
            <li v-for="hint in hints" :key="hint.id" class="hint">
              <span class="hint-name">{{ hint.name }}</span>
              <span :class="['level-chip', LEVEL_CLASS[hint.level]]">{{ hint.level }}</span>
              <span class="hint-text">
                <template v-if="hint.missing && hint.missing.length">빠진 요소: {{ hint.missing.join(', ') }}. </template>{{ hint.nextStep || hint.reason }}
              </span>
            </li>
          </ul>
          <p v-else class="muted">적용되는 기준이 모두 "좋음"이에요. 더 간결하게 말해 보는 연습을 해 볼 수 있어요.</p>
          <div v-if="previousItem.oneFix || previousItem.rewriteTemplate" class="fix">
            <p v-if="previousItem.oneFix" class="fix-line"><span class="fix-label">먼저 고칠 한 가지</span>{{ previousItem.oneFix }}</p>
            <p v-if="previousItem.rewriteTemplate" class="fix-line"><span class="fix-label">고쳐 말해 보기</span>{{ previousItem.rewriteTemplate }}</p>
            <p v-if="previousItem.rewriteTemplate" class="fix-note">[ ] 칸은 직접 겪은 사실로만 채워 주세요. AI가 대신 채우지 않아요.</p>
          </div>
          <button
            type="button"
            class="link-button"
            aria-controls="retry-previous-answer"
            :aria-expanded="showPrevious ? 'true' : 'false'"
            @click="showPrevious = !showPrevious"
          >{{ showPrevious ? `${previousAttempt}회차 답변 접기` : `${previousAttempt}회차 답변 보기` }}</button>
          <p v-show="showPrevious" id="retry-previous-answer" class="previous-answer">{{ previousAnswer }}</p>
        </section>

        <section class="card" aria-labelledby="retry-input-title">
          <div class="input-head">
            <h2 id="retry-input-title" class="card-title"><label for="retry-answer">나의 {{ nextAttempt }}회차 답변</label></h2>
            <span class="count">{{ answer.length.toLocaleString('ko-KR') }} / {{ MAX_LENGTH.toLocaleString('ko-KR') }}자</span>
          </div>
          <AppNotice v-if="demo" tone="info" class="demo-note">데모에서는 가상의 지원자 A가 보완점을 반영해 고친 샘플 답변으로 진행돼요.</AppNotice>
          <textarea
            id="retry-answer"
            v-model="answer"
            :maxlength="MAX_LENGTH"
            :readonly="demo || loading"
            :disabled="!canSubmitMore"
            :placeholder="`보완할 점을 반영해 다시 답해 보세요 (${MIN_LENGTH}자 이상)`"
            aria-describedby="retry-input-note"
            @input="errorMessage = ''"
          ></textarea>
          <p id="retry-input-note" class="input-note">
            <template v-if="!canSubmitMore && remaining === 0">이 문항은 재도전을 모두 사용했어요(3회). 다른 문항을 연습해 보세요.</template>
            <template v-else-if="!canSubmitMore">데모에서는 재도전을 한 번까지 체험할 수 있어요.</template>
            <template v-else>남은 재도전 {{ remaining }}회 · 평가에 실패하면 횟수로 세지 않아요. 답변은 평가에만 쓰이고 서비스 서버를 거쳐 OpenAI로 전송돼요.</template>
          </p>
          <AppNotice v-if="errorMessage" tone="error" class="input-error">{{ errorMessage }}</AppNotice>
          <div class="input-actions">
            <AppButton v-if="!demo && canSubmitMore" variant="secondary" size="lg" :disabled="loading" @click="loadPrevious">{{ previousAttempt }}회차 답변 불러와 고치기</AppButton>
            <AppButton size="lg" :loading="loading" :disabled="loading || !canSubmitMore" @click="submit">
              {{ loading ? '평가하는 중 (보통 5~15초)' : '다시 평가 받기' }}
              <template #trailing>↗</template>
            </AppButton>
          </div>
        </section>
      </template>

      <template v-else-if="comparedAttempt">
        <RetryComparison
          :first-item="firstItem"
          :second-item="comparedAttempt.item"
          :second-answer="comparedAttempt.answer"
          :attempt="comparedAttempt.attempt"
          :rubric="rubric"
          :number="record.number"
        />
        <ol v-if="attempts.length > 1" class="history" aria-label="재도전 기록">
          <li v-for="entry in attempts" :key="entry.attempt">
            <button
              type="button"
              :class="['history-item', { 'is-current': entry.attempt === comparedAttempt.attempt }]"
              :aria-pressed="entry.attempt === comparedAttempt.attempt ? 'true' : 'false'"
              @click="comparedAttempt = entry"
            >{{ entry.attempt }}회차 {{ scoreQuestion(entry.item, rubric).points }} / {{ scoreQuestion(entry.item, rubric).max }}</button>
          </li>
        </ol>
        <div class="compare-actions">
          <AppButton v-if="canSubmitMore" size="lg" @click="again">한 번 더 다시 답하기 (남은 {{ remaining }}회)</AppButton>
          <AppButton variant="secondary" size="lg" @click="emit('close')">리포트로 돌아가기</AppButton>
        </div>
        <p v-if="!canSubmitMore" class="input-note">
          {{ remaining === 0 ? '이 문항은 재도전을 모두 사용했어요(3회). 다른 문항을 연습해 보세요.' : '데모에서는 재도전을 한 번까지 체험할 수 있어요.' }}
        </p>
      </template>
    </div>
  </div>
</template>

<style scoped src="../../styles/evaluation.css"></style>
<style scoped>
.practice-window {
  position: fixed;
  inset: 0;
  z-index: 9999;
  overflow-x: hidden;
  overflow-y: auto;
  background: var(--color-bg);
  color: var(--color-text);
}
.practice-container { width: min(880px, calc(100% - var(--space-12))); margin: 0 auto; padding: var(--space-8) 0 var(--space-16); }
.back {
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  cursor: pointer;
}
.back:hover { border-color: var(--color-border-emphasis); }
.back:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.kicker { margin: var(--space-5) 0 0; color: var(--color-brand-hover); font-size: var(--fs-sm); font-weight: var(--fw-bold); }
.title { margin: var(--space-1) 0 0; font-size: var(--fs-4xl); letter-spacing: -.5px; }
.title:focus { outline: none; }
.title:focus-visible { box-shadow: var(--focus-ring); border-radius: var(--radius-sm); }
.question { max-width: 45em; margin: var(--space-3) 0 0; font-size: var(--fs-lg); font-weight: var(--fw-semibold); line-height: 1.8; word-break: keep-all; }
.card { margin-top: var(--space-5); padding: var(--space-6); border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-surface); }
.card-title { margin: 0; font-size: var(--fs-xl); }
.card-sub { margin-left: var(--space-2); color: var(--color-text-secondary); font-size: var(--fs-sm); font-weight: var(--fw-semibold); }
.hint-list { display: grid; gap: var(--space-2); margin: var(--space-3) 0 0; padding: 0; list-style: none; }
.hint { display: grid; grid-template-columns: 7.5em auto minmax(0, 1fr); align-items: baseline; gap: var(--space-1) var(--space-3); }
.hint-name { font-size: var(--fs-sm); font-weight: var(--fw-bold); }
.hint-text { color: var(--color-text-secondary); font-size: var(--fs-sm); line-height: 1.7; word-break: keep-all; }
.muted { margin: var(--space-3) 0 0; color: var(--color-text-muted); font-size: var(--fs-sm); }
.fix { margin: var(--space-4) 0 var(--space-3); padding: var(--space-3) var(--space-4); border-radius: var(--radius-md); background: var(--color-brand-subtle); }
.fix-line { margin: 0; font-size: var(--fs-sm); line-height: 1.8; word-break: keep-all; overflow-wrap: anywhere; }
.fix-line + .fix-line { margin-top: var(--space-1); }
.fix-label { display: inline-block; margin-right: var(--space-2); color: var(--color-brand-hover); font-weight: var(--fw-bold); }
.fix-note { margin: var(--space-2) 0 0; color: var(--color-text-secondary); font-size: var(--fs-xs); }
.previous-answer { margin: var(--space-2) 0 0; padding: var(--space-3) var(--space-4); border-radius: var(--radius-md); background: var(--color-surface-muted); color: var(--color-text-secondary); font-size: var(--fs-md); line-height: 1.8; white-space: pre-wrap; word-break: keep-all; overflow-wrap: anywhere; }
.input-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: var(--space-2); }
.count { color: var(--color-text-muted); font-size: var(--fs-sm); }
.demo-note { margin-top: var(--space-2); }
textarea {
  box-sizing: border-box;
  width: 100%;
  min-height: calc(var(--space-16) * 3);
  margin-top: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-size: var(--fs-base);
  line-height: 1.8;
  resize: vertical;
}
textarea:focus-visible { outline: none; border-color: var(--color-brand); box-shadow: var(--focus-ring); }
textarea[readonly] { background: var(--color-surface-muted); }
.input-note { margin: var(--space-2) 0 0; color: var(--color-text-secondary); font-size: var(--fs-xs); line-height: 1.6; word-break: keep-all; }
.input-error { margin-top: var(--space-2); }
.input-actions, .compare-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--space-2); margin-top: var(--space-4); }
.history { display: flex; flex-wrap: wrap; gap: var(--space-2); margin: var(--space-4) 0 0; padding: 0; list-style: none; }
.history-item {
  padding: var(--space-1) var(--space-3);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-size: var(--fs-sm);
  cursor: pointer;
}
.history-item.is-current { border-color: var(--color-brand); background: var(--color-brand-subtle); color: var(--color-brand-hover); font-weight: var(--fw-bold); }
.history-item:focus-visible { outline: none; box-shadow: var(--focus-ring); }
@media (max-width: 600px) {
  .practice-container { width: calc(100% - var(--space-8)); padding-top: var(--space-5); }
  .card { padding: var(--space-4); }
  .title { font-size: var(--fs-3xl); }
  .hint { grid-template-columns: auto minmax(0, 1fr); }
  .hint-text { grid-column: 1 / -1; }
  .input-actions > *, .compare-actions > * { flex: 1 1 100%; }
}
</style>
