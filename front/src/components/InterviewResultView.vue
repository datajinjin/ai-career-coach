<script setup>
import AppDemoTag from './common/AppDemoTag.vue'
import { isDemoMode } from '../demo/demoMode.js'
import AppDemoBanner from './common/AppDemoBanner.vue'
import { computed, nextTick, onMounted, ref } from 'vue'
import InterviewFeedback from './InterviewFeedback.vue'
import AppButton from './common/AppButton.vue'
import PostureFeedback from './PostureFeedback.vue'
import FaceExpressionFeedback from './FaceExpressionFeedback.vue'
import EvaluationSummary from './evaluation/EvaluationSummary.vue'
import EvaluationQuestionCard from './evaluation/EvaluationQuestionCard.vue'
import RubricGuideDialog from './evaluation/RubricGuideDialog.vue'
import EvaluationReliabilityPanel from './evaluation/EvaluationReliabilityPanel.vue'
import RetryPractice from './evaluation/RetryPractice.vue'
import { loadRetries } from '../services/interviewRetry.js'
import { attemptsFor, remainingRetries } from '../services/retryStore.mjs'
import { compareAttempts, deltaLabel } from '../services/retryCompare.mjs'
import { scoreQuestion } from '../services/evaluationScore.mjs'
import { rubric, requestEvaluation, saveEvaluation, loadEvaluation, mergeEvaluation } from '../services/interviewEvaluation.js'
import { pickHighlights } from '../services/evaluationScore.mjs'

const demo = isDemoMode()

// 면접의 기존 정보와 표정 분석 데이터를 같은 결과 화면에 전달합니다.
const props = defineProps({
  company: { type: String, default: '' },
  position: { type: String, default: '' },
  personality: { type: String, default: '' },
  history: { type: Array, default: () => [] },
  // 채용공고 맞춤 정보 { context, bases } (선택)
  jobInfo: { type: Object, default: null },
  expressionSummary: { type: Object, default: null },
  expressionSessionId: { type: String, default: '' }
})

// back: 면접 종료 화면으로 / home: 다시 면접 보기(설정 화면) / open-resume: 자기소개서 작성 화면
const emit = defineEmits(['back', 'home', 'open-resume'])

const text = value => (typeof value === 'string' ? value.trim() : '')
const metaItems = computed(() => [
  text(props.company),
  text(props.position),
  text(props.personality),
  `답변 ${props.history.length}개`
].filter(Boolean))

// 질문·답변 기록 (처음 3개만 펼침)
const RECORDS_OPEN = 3
const records = computed(() => props.history
  .filter(item => item && (text(item.question) || text(item.answer)))
  .map((item, index) => ({
    number: Number.isInteger(item.number) ? item.number : index + 1,
    stage: text(item.stage),
    question: text(item.question),
    answer: text(item.answer)
  })))
const recordsExpanded = ref(false)
const visibleRecords = computed(() => records.value.slice(0, RECORDS_OPEN))
const hiddenRecords = computed(() => records.value.slice(RECORDS_OPEN))

// ===== 답변별 루브릭 평가 =====
// 종합 피드백(InterviewFeedback)과 따로 요청합니다. 평가가 실패해도 피드백과 기존 기록 화면은 그대로입니다.
// evalState: loading → ok | error | unavailable(평가 API가 없거나 응답이 비어 있음: 기존 화면만 표시)
const settings = computed(() => ({ company: props.company, position: props.position, personality: props.personality }))
const evaluation = ref(null)

// 문항 카드에 보여 줄 채용공고 정보: 질문 근거(basis)와 연결된 공고 역량(평가의 linkedCompetency, 직무 연결 A안)
function jobInfoFor(item) {
  const info = props.jobInfo
  if (!info?.context) return null
  const key = String(item.number)
  const basis = Object.prototype.hasOwnProperty.call(info.bases || {}, key) ? { value: info.bases[key] } : null
  const competency = item.linkedCompetency ? info.context.competencies.find(c => c.id === item.linkedCompetency) : null
  const linked = competency ? { name: competency.name, quote: competency.evidence?.[0]?.text || '', source: competency.source } : null
  return basis || linked ? { basis, linked } : null
}
const evalState = ref('loading')
const evalError = ref('')
const retrying = ref(new Set())
const guideOpen = ref(false)
const reliabilityOpen = ref(false)
// 평가 기준 보기에서 열면: 대화상자를 닫아 포커스가 원래 버튼으로 돌아간 뒤 패널을 엽니다(닫으면 그 버튼으로 복귀).
async function openReliabilityFromGuide() {
  guideOpen.value = false
  await nextTick()
  await nextTick()
  reliabilityOpen.value = true
}
const demoSpotlight = ref(null)
const demoScenario = ref(null)
const showEvaluation = computed(() => evalState.value === 'ok' && Boolean(evaluation.value))

async function runEvaluation(numbers = null) {
  if (numbers) {
    retrying.value = new Set([...retrying.value, ...numbers])
  } else {
    evalState.value = 'loading'
    evalError.value = ''
  }
  try {
    const result = await requestEvaluation(settings.value, props.history, numbers, props.jobInfo?.context || null)
    if (result.status === 'ok') {
      evaluation.value = numbers ? mergeEvaluation(evaluation.value, result.evaluation) : result.evaluation
      evalState.value = 'ok'
      saveEvaluation(settings.value, props.history, evaluation.value)
    } else if (numbers) {
      // 문항 다시 평가가 실패하면 그 문항의 안내만 바꿉니다.
      evaluation.value = mergeEvaluation(evaluation.value, {
        items: numbers.map(number => ({ number, status: 'failed', excluded: false, message: result.message || '다시 평가하지 못했어요. 잠시 후 다시 시도해 주세요.' }))
      })
    } else if (result.status === 'unavailable') {
      evalState.value = 'unavailable'
    } else {
      evalState.value = 'error'
      evalError.value = result.message
    }
  } finally {
    if (numbers) retrying.value = new Set([...retrying.value].filter(number => !numbers.includes(number)))
  }
}

onMounted(async () => {
  if (!records.value.length) {
    evalState.value = 'unavailable'
    return
  }
  if (demo) {
    const { loadDemoScenario, demoSpotlightQuestion } = await import(/* webpackChunkName: "demo" */ '../demo/demoData.js')
    demoScenario.value = await loadDemoScenario()
    demoSpotlight.value = demoSpotlightQuestion(demoScenario.value)
  }
  retryStore.value = loadRetries(settings.value, props.history)
  // 같은 면접의 저장된 평가가 있으면 다시 요청하지 않습니다.
  const saved = loadEvaluation(settings.value, props.history)
  if (saved) {
    evaluation.value = saved
    evalState.value = 'ok'
    return
  }
  runEvaluation()
})

const recordFor = number => records.value.find(item => item.number === number) || { number, stage: '', question: '', answer: '' }
const evalItems = computed(() => (evaluation.value?.items || []).filter(item => records.value.some(record => record.number === item.number)))

// 먼저 볼 문항: 데모에서는 시나리오가 정한 문항(약점 → 2회차 개선 장면의 시작점), 그 밖에는 "먼저 보완할 점"의 문항
const spotlightNumber = computed(() => {
  if (!showEvaluation.value) return null
  const candidates = [demo ? demoSpotlight.value : null, pickHighlights(evalItems.value, rubric).fix?.number]
  return candidates.find(number => number && evalItems.value.some(item => item.number === number && !item.excluded)) || null
})
const spotlightItem = computed(() => evalItems.value.find(item => item.number === spotlightNumber.value) || null)

const EVAL_OPEN = 3
const evalExpanded = ref(false)
const visibleEvalItems = computed(() => evalItems.value.slice(0, EVAL_OPEN))
const hiddenEvalItems = computed(() => evalItems.value.slice(EVAL_OPEN))

// ===== 재도전 (W4) =====
// 1회차 평가·면접 기록·종합 피드백은 그대로 두고, 재도전 기록만 따로 쌓습니다.
const retryStore = ref(null)
const practiceNumber = ref(null)
const practiceStartsWithHistory = ref(false)
let practiceReturnFocus = null

function demoSampleAnswer(number, attemptCount) {
  if (!demo || !demoScenario.value) return ''
  if (!(demoScenario.value.interview.retry?.questions || []).includes(number)) return ''
  const turn = demoScenario.value.interview.turns.find(item => item.number === number)
  return turn?.attempts?.[attemptCount + 1]?.answer || ''
}

function practiceInfo(item) {
  if (!retryStore.value || item.status !== 'done' || item.excluded) return null
  const attempts = attemptsFor(retryStore.value, item.number)
  const last = attempts[attempts.length - 1]
  let latest = null
  if (last) {
    const comparison = compareAttempts(item, last.item, rubric)
    latest = { attempt: last.attempt, points: comparison.second.points, max: comparison.second.max, label: deltaLabel(comparison) }
  }
  const remaining = remainingRetries(retryStore.value, item.number)
  let state = 'allowed'
  if (remaining === 0) state = 'limit'
  else if (demo && !(demoScenario.value?.interview.retry?.questions || []).includes(item.number)) state = 'demoOther'
  else if (demo && !demoSampleAnswer(item.number, attempts.length)) state = 'demoUsed'
  return { state, remaining, latest }
}

const practiceNumbers = computed(() => evalItems.value.filter(item => practiceInfo(item)?.state === 'allowed').map(item => item.number))
const retrySummary = computed(() => evalItems.value
  .filter(item => practiceInfo(item)?.latest)
  .map(item => {
    const first = scoreQuestion(item, rubric)
    const info = practiceInfo(item)
    return { number: item.number, first: `${first.points} / ${first.max}`, latest: `${info.latest.points} / ${info.latest.max}`, label: info.latest.label }
  }))
const practiceItem = computed(() => evalItems.value.find(item => item.number === practiceNumber.value) || null)

function openPractice(number, withHistory = false) {
  practiceReturnFocus = document.activeElement
  practiceStartsWithHistory.value = withHistory
  practiceNumber.value = number
}
function closePractice() {
  practiceNumber.value = null
  const target = practiceReturnFocus
  practiceReturnFocus = null
  nextTick(() => target?.focus?.())
}

async function focusQuestion(number) {
  if (hiddenEvalItems.value.some(item => item.number === number)) evalExpanded.value = true
  await nextTick()
  const target = document.getElementById(`eval-question-${number}`)
  if (!target) return
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
  target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' })
  target.focus({ preventScroll: true })
}
</script>

<template>
  <div class="result-window">
    <AppDemoBanner v-if="demo" current="report" />
    <div class="result-container">
      <header class="result-header">
        <p class="result-kicker">면접 완료</p>
        <h1>AI 면접 결과 리포트</h1>
        <AppDemoTag v-if="demo" />
        <ul v-if="metaItems.length" class="meta-list" aria-label="면접 정보">
          <li v-for="item in metaItems" :key="item">{{ item }}</li>
        </ul>
      </header>

      <!-- 1. 답변 기준 충족도 요약 (평가 API가 없으면 표시하지 않음) -->
      <EvaluationSummary
        v-if="evalState !== 'unavailable'"
        class="report-section"
        :state="evalState"
        :evaluation="evaluation"
        :rubric="rubric"
        :error-message="evalError"
        :retry-summary="retrySummary"
        :practice-numbers="practiceNumbers"
        @practice="number => openPractice(number)"
        @retry="runEvaluation()"
        @open-guide="guideOpen = true"
        @open-reliability="reliabilityOpen = true"
        @focus-question="focusQuestion"
      />

      <!-- 2. 먼저 볼 문항 -->
      <section v-if="spotlightItem" class="report-section" aria-labelledby="report-spotlight-title">
        <h2 id="report-spotlight-title" class="visually-hidden">먼저 볼 문항</h2>
        <EvaluationQuestionCard
          :item="spotlightItem"
          :record="recordFor(spotlightItem.number)"
          :job="jobInfoFor(spotlightItem)"
          :rubric="rubric"
          spotlight
          :retrying="retrying.has(spotlightItem.number)"
          :practice="practiceInfo(spotlightItem)"
          @retry="number => runEvaluation([number])"
          @practice="number => openPractice(number)"
          @practice-history="number => openPractice(number, true)"
        />
      </section>

      <!-- 3. AI 종합 평가: 핵심 요약 → 상세 -->
      <InterviewFeedback
        class="report-section"
        :company="company"
        :position="position"
        :personality="personality"
        :history="history"
        :evaluation="showEvaluation ? evaluation : null"
        :retry-store="showEvaluation ? retryStore : null"
      >
        <template #actions>
          <AppButton size="lg" @click="emit('open-resume')">
            자소서 보완하러 가기
            <template #trailing>↗</template>
          </AppButton>
          <AppButton variant="secondary" size="lg" @click="emit('home')">다시 면접 보기</AppButton>
        </template>
      </InterviewFeedback>

      <!-- 4. 문항별 평가 (평가가 있을 때) -->
      <section v-if="showEvaluation" class="report-section card" aria-labelledby="report-eval-title">
        <div class="card-title-row">
          <h2 id="report-eval-title" class="card-title">문항별 평가</h2>
          <span class="count">{{ evalItems.length }}개</span>
        </div>
        <ol class="record-list">
          <li v-for="item in visibleEvalItems" :key="'ev' + item.number">
            <p v-if="item.number === spotlightNumber" class="spotlight-stub">
              질문 {{ String(item.number).padStart(2, '0') }} — 위의 '먼저 볼 문항'에 있어요.
              <button type="button" class="stub-link" @click="focusQuestion(item.number)">이동</button>
            </p>
            <EvaluationQuestionCard
              v-else
              :item="item"
              :record="recordFor(item.number)"
              :job="jobInfoFor(item)"
              :rubric="rubric"
              :retrying="retrying.has(item.number)"
              :practice="practiceInfo(item)"
              @retry="number => runEvaluation([number])"
              @practice="number => openPractice(number)"
              @practice-history="number => openPractice(number, true)"
            />
          </li>
        </ol>
        <template v-if="hiddenEvalItems.length">
          <ol v-show="evalExpanded" id="report-more-evaluations" class="record-list more">
            <li v-for="item in hiddenEvalItems" :key="'evh' + item.number">
              <p v-if="item.number === spotlightNumber" class="spotlight-stub">
                질문 {{ String(item.number).padStart(2, '0') }} — 위의 '먼저 볼 문항'에 있어요.
                <button type="button" class="stub-link" @click="focusQuestion(item.number)">이동</button>
              </p>
              <EvaluationQuestionCard
                v-else
                :item="item"
                :record="recordFor(item.number)"
                :job="jobInfoFor(item)"
                :rubric="rubric"
                :retrying="retrying.has(item.number)"
                :practice="practiceInfo(item)"
                @retry="number => runEvaluation([number])"
                @practice="number => openPractice(number)"
                @practice-history="number => openPractice(number, true)"
              />
            </li>
          </ol>
          <button
            type="button"
            class="toggle"
            aria-controls="report-more-evaluations"
            :aria-expanded="evalExpanded ? 'true' : 'false'"
            @click="evalExpanded = !evalExpanded"
          >
            {{ evalExpanded ? '접기' : `평가 ${hiddenEvalItems.length}개 더 보기` }}
            <span class="toggle-icon" aria-hidden="true">{{ evalExpanded ? '−' : '+' }}</span>
          </button>
        </template>
      </section>

      <!-- 4. 질문·답변 기록 (평가가 없거나 만들지 못했을 때 기존 화면) -->
      <section v-else-if="records.length" class="report-section card" aria-labelledby="report-records-title">
        <div class="card-title-row">
          <h2 id="report-records-title" class="card-title">질문·답변 기록</h2>
          <span class="count">{{ records.length }}개</span>
        </div>
        <ol class="record-list">
          <li v-for="item in visibleRecords" :key="'v' + item.number" class="record">
            <p class="record-meta"><strong>질문 {{ String(item.number).padStart(2, '0') }}</strong><span v-if="item.stage">{{ item.stage }}</span></p>
            <p class="record-question">{{ item.question || '질문 내용이 없어요' }}</p>
            <p class="record-answer"><span class="tag">내 답변</span>{{ item.answer || '답변 내용이 없어요' }}</p>
          </li>
        </ol>
        <template v-if="hiddenRecords.length">
          <ol v-show="recordsExpanded" id="report-more-records" class="record-list more">
            <li v-for="item in hiddenRecords" :key="'h' + item.number" class="record">
              <p class="record-meta"><strong>질문 {{ String(item.number).padStart(2, '0') }}</strong><span v-if="item.stage">{{ item.stage }}</span></p>
              <p class="record-question">{{ item.question || '질문 내용이 없어요' }}</p>
              <p class="record-answer"><span class="tag">내 답변</span>{{ item.answer || '답변 내용이 없어요' }}</p>
            </li>
          </ol>
          <button
            type="button"
            class="toggle"
            aria-controls="report-more-records"
            :aria-expanded="recordsExpanded ? 'true' : 'false'"
            @click="recordsExpanded = !recordsExpanded"
          >
            {{ recordsExpanded ? '접기' : `기록 ${hiddenRecords.length}개 더 보기` }}
            <span class="toggle-icon" aria-hidden="true">{{ recordsExpanded ? '−' : '+' }}</span>
          </button>
        </template>
      </section>

      <!-- 5. 참고 지표: 자세·표정 -->
      <section class="report-section indicators" aria-labelledby="report-indicators-title">
        <h2 id="report-indicators-title" class="group-title">참고 지표: 자세·표정</h2>
        <p class="group-note">
          카메라 영상은 이 브라우저 안에서만 분석하고 서버로 전송하거나 저장하지 않아요.
          조명·카메라 각도에 따라 달라지는 연습용 참고 지표이며, 감정·자신감·집중력을 판단하지 않아요.
        </p>
        <div class="indicator-stack">
          <PostureFeedback
            :company="company"
            :position="position"
            :personality="personality"
            :history="history"
            :active="true"
          />
          <FaceExpressionFeedback
            embedded
            :summary="expressionSummary"
            :session-id="expressionSessionId"
          />
        </div>
      </section>

      <!-- 6. 다음 행동 -->
      <footer class="result-footer" aria-labelledby="report-next-title">
        <div class="footer-info">
          <h2 id="report-next-title">다음 단계</h2>
          <p>피드백을 바탕으로 자기소개서를 다듬고 다시 연습해 보세요.</p>
        </div>
        <div class="footer-actions">
          <AppButton size="lg" @click="emit('open-resume')">
            자소서 보완하러 가기
            <template #trailing>↗</template>
          </AppButton>
          <AppButton variant="secondary" size="lg" @click="emit('home')">다시 면접 보기</AppButton>
          <button type="button" class="text-button" @click="emit('back')">면접 종료 화면으로</button>
        </div>
      </footer>
    </div>
    <RubricGuideDialog :open="guideOpen" :rubric="rubric" @close="guideOpen = false" @reliability="openReliabilityFromGuide" />
    <EvaluationReliabilityPanel :open="reliabilityOpen" initial-target="interview" @close="reliabilityOpen = false" />
    <RetryPractice
      v-if="practiceItem && retryStore"
      :key="practiceItem.number"
      :record="recordFor(practiceItem.number)"
      :first-item="practiceItem"
      :store="retryStore"
      :settings="settings"
      :rubric="rubric"
      :demo="demo"
      :demo-answer="demoSampleAnswer(practiceItem.number, attemptsFor(retryStore, practiceItem.number).length)"
      :start-with-history="practiceStartsWithHistory"
      @saved="store => { retryStore = store }"
      @close="closePractice"
    />
  </div>
</template>

<style scoped>
/* 면접 결과 리포트 — 값은 global.css의 토큰만 사용합니다. */
.result-window {
  position: fixed;
  inset: 0;
  z-index: 9999;
  width: 100%;
  height: 100vh;
  height: 100dvh;
  overflow-x: hidden;
  overflow-y: auto;
  background: var(--color-bg);
  color: var(--color-text);
}
.result-container {
  width: min(1040px, calc(100% - var(--space-12)));
  margin: 0 auto;
  padding: var(--space-10) 0 var(--space-16);
}

.result-header { margin-bottom: var(--space-6); }
.result-kicker {
  display: inline-flex;
  margin: 0 0 var(--space-3);
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-pill);
  background: var(--color-brand-subtle);
  color: var(--color-brand-hover);
  font-size: var(--fs-xs);
  font-weight: var(--fw-bold);
}
.result-header h1 {
  margin: 0;
  font-size: var(--fs-fluid-title);
  letter-spacing: -1.1px;
  word-break: keep-all;
}
.meta-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin: var(--space-3) 0 0;
  padding: 0;
  list-style: none;
}
.meta-list li {
  min-width: 0;
  padding: var(--space-1) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  background: var(--color-surface);
  color: var(--color-text-secondary);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  overflow-wrap: anywhere;
}

.report-section { margin-top: var(--space-5); }
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
.spotlight-stub {
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border: 1px dashed var(--color-brand-border);
  border-radius: var(--radius-lg);
  color: var(--color-text-secondary);
  font-size: var(--fs-sm);
}
.stub-link {
  margin-left: var(--space-2);
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-brand);
  font: inherit;
  font-weight: var(--fw-bold);
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
.stub-link:focus-visible { outline: none; border-radius: var(--radius-sm); box-shadow: var(--focus-ring); }
.card {
  padding: var(--space-6) var(--space-8);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
}
.card-title-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
}
.card-title { margin: 0; font-size: var(--fs-2xl); letter-spacing: -.5px; }
.count { color: var(--color-text-muted); font-size: var(--fs-sm); font-weight: var(--fw-semibold); }

/* 질문·답변 기록 */
.record-list {
  display: grid;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}
.record-list.more { margin-top: var(--space-3); }
.record {
  padding: var(--space-4) var(--space-5);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}
.record-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--fs-xs);
}
.record-meta strong { color: var(--color-brand-hover); }
.record-question,
.record-answer {
  max-width: 45em;
  margin: var(--space-2) 0 0;
  font-size: var(--fs-md);
  line-height: 1.8;
  white-space: pre-wrap;
  word-break: keep-all;
  overflow-wrap: anywhere;
}
.record-question { color: var(--color-text); font-weight: var(--fw-semibold); }
.record-answer {
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-surface-muted);
  color: var(--color-text-secondary);
}
.tag {
  display: inline-block;
  margin-right: var(--space-2);
  padding: 0 var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  color: var(--color-text-secondary);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-bold);
  line-height: 1.8;
  vertical-align: 1px;
}
.toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  margin-top: var(--space-4);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  cursor: pointer;
}
.toggle:hover { border-color: var(--color-border-emphasis); }
.toggle:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.toggle-icon {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: var(--radius-circle);
  background: var(--color-surface-muted);
  line-height: 1;
}

/* 참고 지표 묶음 */
.indicators { margin-top: var(--space-10); }
.group-title { margin: 0; font-size: var(--fs-2xl); letter-spacing: -.5px; }
.group-note {
  max-width: 45em;
  margin: var(--space-2) 0 var(--space-4);
  color: var(--color-text-secondary);
  font-size: var(--fs-sm);
  line-height: 1.8;
  word-break: keep-all;
}
.indicator-stack { display: grid; gap: var(--space-5); }
.indicator-stack :deep(.posture-report),
.indicator-stack :deep(.expression-report-block),
.indicator-stack :deep(.expression-report-panel) { width: 100%; max-width: 100%; margin: 0; }

/* 다음 행동 */
.result-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-6);
  margin-top: var(--space-10);
  padding: var(--space-6) var(--space-8);
  border: 1px solid var(--color-brand-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
}
.footer-info h2 { margin: 0; font-size: var(--fs-xl); }
.footer-info p {
  margin: var(--space-2) 0 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-sm);
  line-height: 1.8;
  word-break: keep-all;
}
.footer-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-2);
  flex-shrink: 0;
}
.text-button {
  padding: var(--space-2) var(--space-3);
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
.text-button:hover { color: var(--color-text); }
.text-button:focus-visible { outline: none; box-shadow: var(--focus-ring); }

@media (max-width: 1024px) {
  .result-container { width: calc(100% - var(--space-10)); }
}
@media (max-width: 720px) {
  .result-container { width: calc(100% - var(--space-8)); padding-top: var(--space-8); }
  .card { padding: var(--space-5); }
  .result-footer { flex-direction: column; align-items: stretch; padding: var(--space-5); }
  .footer-actions { flex-direction: column; align-items: stretch; }
  .footer-actions > * { width: 100%; }
}
@media (max-width: 520px) {
  .result-container { width: calc(100% - var(--space-6)); padding-top: var(--space-6); }
  .record { padding: var(--space-4); }
}
</style>
