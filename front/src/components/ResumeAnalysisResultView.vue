<script setup>
import AppDemoTag from './common/AppDemoTag.vue'
import { isDemoMode } from '../demo/demoMode.js'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import AppHeader from './common/AppHeader.vue'
import AppFooter from './common/AppFooter.vue'
import AppCard from './common/AppCard.vue'
import AppButton from './common/AppButton.vue'
import AppEmptyState from './common/AppEmptyState.vue'
import ResumeEvidenceCard from './evaluation/ResumeEvidenceCard.vue'
import RubricGuideDialog from './evaluation/RubricGuideDialog.vue'
import EvaluationReliabilityPanel from './evaluation/EvaluationReliabilityPanel.vue'
import resumeRubric from '../data/resumeRubric.json'
import { scoreQuestion } from '../services/evaluationScore.mjs'
import { evaluationPayload } from '../services/resumeEvaluationStore.mjs'
import { MAX_EVALUATION_ANSWER, loadResumeEvaluation, requestResumeEvaluation, saveResumeEvaluation } from '../services/resumeEvaluation.js'

const demo = isDemoMode()

// AI 분석 완료 시 App.vue로부터 실제 분석 결과를 전달받습니다.
const props = defineProps({
  result: { type: Object, required: true }
})
const emit = defineEmits(['back', 'edit-resume', 'start-interview'])

// ===== 화면 표시용 정리 =====
// 실제 AI 응답에는 빈 항목이나 빠진 필드가 있을 수 있어, 보여 주기 전에만 걸러 냅니다.
// (응답 자체나 저장 데이터는 바꾸지 않습니다.)
const text = value => (typeof value === 'string' ? value.trim() : '')
const list = value => (Array.isArray(value) ? value : [])
const strings = value => list(value).map(text).filter(Boolean)

const analysis = computed(() => props.result?.analysis || {})
const summary = computed(() => text(analysis.value.summary))
const criteria = computed(() => list(analysis.value.criteria)
  .filter(item => item && (text(item.name) || text(item.reason)))
  .map(item => ({ name: text(item.name) || '평가 항목', assessment: text(item.assessment) || '보통', reason: text(item.reason) })))
const strengths = computed(() => strings(analysis.value.strengths))
const improvements = computed(() => list(analysis.value.improvements)
  .filter(item => item && (text(item.issue) || text(item.suggestion) || text(item.original)))
  .map(item => ({ original: text(item.original), issue: text(item.issue), suggestion: text(item.suggestion) })))
const questionsToClarify = computed(() => strings(analysis.value.questionsToClarify))
const interviewQuestions = computed(() => strings(analysis.value.interviewQuestions))
const hasDetails = computed(() => criteria.value.length + strengths.value.length + improvements.value.length +
  questionsToClarify.value.length + interviewQuestions.value.length > 0)

const entries = computed(() => Array.isArray(props.result?.entries) ? props.result.entries : [])
const analyzedEntry = computed(() =>
  entries.value.find(item => item.id === props.result?.selectedEntryId) || entries.value[0] || null
)
const analyzedIndex = computed(() => Math.max(1, entries.value.findIndex(item => item.id === analyzedEntry.value?.id) + 1))
const numberOfCompletedEntries = computed(() => entries.value.filter(item => item?.question?.trim() && item?.answer?.trim()).length)
const metaItems = computed(() => [
  text(props.result?.company),
  text(props.result?.position),
  `문항 ${String(analyzedIndex.value).padStart(2, '0')}`
].filter(Boolean))

function assessmentClass(assessment) {
  if (assessment === '좋음') return 'good'
  if (assessment === '보완 필요') return 'needs-work'
  return 'average'
}

// 항목 평가 집계 (좋음 → 보통 → 보완 필요 순서)
const tally = computed(() => {
  const order = ['좋음', '보통', '보완 필요']
  const counts = new Map()
  criteria.value.forEach(item => counts.set(item.assessment, (counts.get(item.assessment) || 0) + 1))
  return [...counts.entries()]
    .sort((a, b) => (order.indexOf(a[0]) + 1 || 9) - (order.indexOf(b[0]) + 1 || 9))
    .map(([label, count]) => ({ label, count, tone: assessmentClass(label) }))
})

// 접기·펼치기
const IMPROVEMENTS_OPEN = 2
const improvementsExpanded = ref(false)
const visibleImprovements = computed(() => improvements.value.slice(0, IMPROVEMENTS_OPEN))
const hiddenImprovements = computed(() => improvements.value.slice(IMPROVEMENTS_OPEN))
const originalExpanded = ref(false)
const legacyExpanded = ref(false)

// ===== 근거 인용 평가 (W5) =====
// 결과 화면을 열면 자동으로 요청합니다. 같은 문항·같은 내용이면 저장본을 보여 주고 다시 요청하지 않습니다.
// 기존 분석 결과(analysis)와 별개이며, 실패해도 기존 결과 표시는 그대로입니다.
const evidence = reactive({ status: 'idle', evaluation: null, message: '' })
const guideOpen = ref(false)
const reliabilityOpen = ref(false)
// 기준 보기 대화상자에서 열면: 대화상자를 닫아 포커스가 '기준 보기' 버튼으로 돌아간 뒤 패널을 엽니다(닫으면 그 버튼으로 복귀).
async function openReliabilityFromGuide() {
  guideOpen.value = false
  await nextTick()
  await nextTick()
  reliabilityOpen.value = true
}
let evidenceController = null
const evidencePayload = computed(() => (analyzedEntry.value
  ? evaluationPayload({ company: props.result?.company, position: props.result?.position, question: analyzedEntry.value.question, answer: analyzedEntry.value.answer })
  : null))
const evidenceDone = computed(() => evidence.status === 'done')
const evidenceScore = computed(() => {
  if (!evidenceDone.value) return null
  const score = scoreQuestion(evidence.evaluation.item, resumeRubric)
  return score.max ? Math.round((score.points / score.max) * 100) : null
})

async function startEvidence() {
  const payload = evidencePayload.value
  if (!payload) return
  evidenceController?.abort()
  evidenceController = null
  if (payload.answer.length > MAX_EVALUATION_ANSWER) {
    Object.assign(evidence, {
      status: 'tooLong',
      evaluation: null,
      message: `근거 평가는 ${MAX_EVALUATION_ANSWER.toLocaleString('ko-KR')}자까지 할 수 있어요. (지금 ${payload.answer.length.toLocaleString('ko-KR')}자) 다른 분석 결과는 아래에서 볼 수 있어요.`
    })
    return
  }
  const saved = loadResumeEvaluation(props.result.selectedEntryId, payload)
  if (saved) {
    Object.assign(evidence, { status: 'done', evaluation: saved, message: '' })
    return
  }
  const controller = new AbortController()
  evidenceController = controller
  Object.assign(evidence, { status: 'loading', evaluation: null, message: '' })
  const timer = setTimeout(() => controller.abort(), 70000)
  try {
    const evaluation = await requestResumeEvaluation(payload, controller.signal)
    if (evidenceController !== controller) return
    saveResumeEvaluation(props.result.selectedEntryId, payload, evaluation)
    Object.assign(evidence, { status: 'done', evaluation, message: '' })
  } catch (error) {
    if (evidenceController !== controller) return // 화면을 떠나 취소됨
    Object.assign(evidence, {
      status: 'error',
      evaluation: null,
      message: error?.name === 'AbortError' ? '근거 평가 응답 시간이 초과됐어요. 다시 시도해 주세요.' : (error?.message || '근거 평가를 만들지 못했어요. 잠시 후 다시 시도해 주세요.')
    })
  } finally {
    clearTimeout(timer)
    if (evidenceController === controller) evidenceController = null
  }
}

onMounted(startEvidence)
onBeforeUnmount(() => {
  const controller = evidenceController
  evidenceController = null
  controller?.abort()
})
</script>

<template>
  <div class="result-page">
    <AppHeader show-home @home="emit('back')" />

    <main class="content">
      <header class="page-head">
        <p class="page-kicker">분석 완료</p>
        <h1>AI 자기소개서 분석 결과</h1>
        <AppDemoTag v-if="demo" />
        <ul v-if="metaItems.length" class="meta-list" aria-label="분석 대상">
          <li v-for="item in metaItems" :key="item">{{ item }}</li>
        </ul>
      </header>

      <!-- 1. 핵심 요약과 다음 행동 -->
      <AppCard class="summary-card" padding="lg" aria-labelledby="analysis-summary-title">
        <h2 id="analysis-summary-title" class="card-title">종합 평가</h2>
        <p class="lead">{{ summary || '종합 평가를 받지 못했어요. 아래 세부 내용을 확인하거나 다시 분석해 보세요.' }}</p>
        <p v-if="evidenceDone" class="evidence-summary">
          근거 평가 기준 충족도 <strong>{{ evidenceScore ?? '—' }} / 100</strong>
          <span class="evidence-summary-note">· {{ resumeRubric.status }}</span>
          <button type="button" class="evidence-guide-link" aria-haspopup="dialog" @click="guideOpen = true">기준 보기</button>
        </p>
        <ul v-else-if="tally.length" class="tally" aria-label="항목 평가 집계">
          <li v-for="item in tally" :key="item.label" :class="['badge', item.tone]">{{ item.label }} {{ item.count }}</li>
        </ul>
        <div class="summary-actions">
          <AppButton size="lg" @click="emit('start-interview')">
            이 자기소개서로 면접 연습
            <template #trailing>↗</template>
          </AppButton>
          <AppButton variant="secondary" size="lg" @click="emit('edit-resume')">수정하고 다시 분석하기</AppButton>
        </div>
      </AppCard>

      <!-- 근거 인용 평가 (W5) -->
      <ResumeEvidenceCard
        v-if="analyzedEntry && evidence.status !== 'idle'"
        :state="evidence"
        :answer="evidencePayload.answer"
        :rubric="resumeRubric"
        @retry="startEvidence"
        @guide="guideOpen = true"
        @reliability="reliabilityOpen = true"
      />

      <AppEmptyState
        v-if="!hasDetails"
        class="section"
        title="세부 분석 항목을 받지 못했어요"
        description="AI 응답에 항목별 평가나 개선 제안이 없었어요. 자기소개서를 다시 분석해 보세요."
      >
        <template #actions>
          <AppButton variant="secondary" @click="emit('edit-resume')">수정하고 다시 분석하기</AppButton>
        </template>
      </AppEmptyState>

      <!-- 2. 항목별 평가 (근거 평가가 성공하면 아래쪽에 '간단 평가(이전 방식)'로 접어서 보여 줌) -->
      <AppCard v-if="criteria.length && !evidenceDone" class="section" aria-labelledby="analysis-criteria-title">
        <h2 id="analysis-criteria-title" class="card-title">항목별 평가</h2>
        <div class="criteria-grid">
          <article v-for="(criterion, index) in criteria" :key="index" class="criterion">
            <div class="criterion-head">
              <span :class="['badge', assessmentClass(criterion.assessment)]">{{ criterion.assessment }}</span>
              <h3>{{ criterion.name }}</h3>
            </div>
            <p v-if="criterion.reason">{{ criterion.reason }}</p>
          </article>
        </div>
      </AppCard>

      <!-- 3. 문장별 개선 제안 -->
      <AppCard v-if="improvements.length" class="section" aria-labelledby="analysis-improve-title">
        <div class="card-title-row">
          <h2 id="analysis-improve-title" class="card-title">문장별 개선 제안</h2>
          <span class="count">{{ improvements.length }}개</span>
        </div>
        <ol class="item-list">
          <li v-for="(item, i) in visibleImprovements" :key="'v' + i" class="item">
            <span class="item-number" aria-hidden="true">{{ i + 1 }}</span>
            <div class="item-body">
              <h3 class="item-title">{{ item.issue || '개선 제안' }}</h3>
              <blockquote v-if="item.original" class="quote"><span class="visually-hidden">원문: </span>{{ item.original }}</blockquote>
              <p v-if="item.suggestion" class="highlight"><strong>개선 방향</strong>{{ item.suggestion }}</p>
            </div>
          </li>
        </ol>
        <template v-if="hiddenImprovements.length">
          <ol v-show="improvementsExpanded" id="analysis-more-improvements" class="item-list more" :start="IMPROVEMENTS_OPEN + 1">
            <li v-for="(item, i) in hiddenImprovements" :key="'h' + i" class="item">
              <span class="item-number" aria-hidden="true">{{ i + IMPROVEMENTS_OPEN + 1 }}</span>
              <div class="item-body">
                <h3 class="item-title">{{ item.issue || '개선 제안' }}</h3>
                <blockquote v-if="item.original" class="quote"><span class="visually-hidden">원문: </span>{{ item.original }}</blockquote>
                <p v-if="item.suggestion" class="highlight"><strong>개선 방향</strong>{{ item.suggestion }}</p>
              </div>
            </li>
          </ol>
          <button
            type="button"
            class="toggle"
            aria-controls="analysis-more-improvements"
            :aria-expanded="improvementsExpanded ? 'true' : 'false'"
            @click="improvementsExpanded = !improvementsExpanded"
          >
            {{ improvementsExpanded ? '접기' : `제안 ${hiddenImprovements.length}개 더 보기` }}
            <span class="toggle-icon" aria-hidden="true">{{ improvementsExpanded ? '−' : '+' }}</span>
          </button>
        </template>
      </AppCard>

      <!-- 4. 강점·구체화할 내용·예상 질문 -->
      <div v-if="strengths.length || questionsToClarify.length || interviewQuestions.length" class="list-grid section">
        <AppCard v-if="strengths.length" aria-labelledby="analysis-strength-title">
          <h2 id="analysis-strength-title" class="card-title small">잘 작성된 부분</h2>
          <ul class="check-list"><li v-for="(item, i) in strengths" :key="i">{{ item }}</li></ul>
        </AppCard>
        <AppCard v-if="questionsToClarify.length" aria-labelledby="analysis-clarify-title">
          <h2 id="analysis-clarify-title" class="card-title small">더 구체화하면 좋은 내용</h2>
          <ul class="dot-list"><li v-for="(item, i) in questionsToClarify" :key="i">{{ item }}</li></ul>
        </AppCard>
        <AppCard v-if="interviewQuestions.length" aria-labelledby="analysis-question-title">
          <h2 id="analysis-question-title" class="card-title small">예상 면접 질문</h2>
          <ol class="number-list"><li v-for="(item, i) in interviewQuestions" :key="i">{{ item }}</li></ol>
          <p class="footnote">실제 모의면접에서는 자기소개서와 답변에 맞춰 새 질문을 만들어요.</p>
        </AppCard>
      </div>

      <!-- 2-1. 간단 평가(이전 방식): 근거 평가가 성공했을 때만, 기본 접힘 -->
      <AppCard v-if="criteria.length && evidenceDone" class="section legacy-card">
        <button
          type="button"
          class="toggle toggle-block"
          aria-controls="analysis-legacy-criteria"
          :aria-expanded="legacyExpanded ? 'true' : 'false'"
          @click="legacyExpanded = !legacyExpanded"
        >
          <span>간단 평가(이전 방식) {{ legacyExpanded ? '접기' : '보기' }}</span>
          <span class="toggle-icon" aria-hidden="true">{{ legacyExpanded ? '−' : '+' }}</span>
        </button>
        <div v-show="legacyExpanded" id="analysis-legacy-criteria" class="original-body">
          <p class="footnote legacy-note">근거 문장 없이 판정한 이전 방식의 항목별 평가예요. 위의 근거 평가와 판정이 다를 수 있어요.</p>
          <div class="criteria-grid">
            <article v-for="(criterion, index) in criteria" :key="index" class="criterion">
              <div class="criterion-head">
                <span :class="['badge', assessmentClass(criterion.assessment)]">{{ criterion.assessment }}</span>
                <h3>{{ criterion.name }}</h3>
              </div>
              <p v-if="criterion.reason">{{ criterion.reason }}</p>
            </article>
          </div>
        </div>
      </AppCard>

      <!-- 5. 분석한 원문 (기본 접힘) -->
      <AppCard v-if="analyzedEntry" class="section original-card">
        <button
          type="button"
          class="toggle toggle-block"
          aria-controls="analysis-original"
          :aria-expanded="originalExpanded ? 'true' : 'false'"
          @click="originalExpanded = !originalExpanded"
        >
          <span>분석한 자기소개서 원문 {{ originalExpanded ? '접기' : '보기' }}</span>
          <span class="toggle-icon" aria-hidden="true">{{ originalExpanded ? '−' : '+' }}</span>
        </button>
        <div v-show="originalExpanded" id="analysis-original" class="original-body">
          <p class="original-question">{{ analyzedEntry.question }}</p>
          <p class="original-answer">{{ analyzedEntry.answer }}</p>
          <p class="footnote">면접에서는 작성을 마친 다른 문항도 함께 참고해요.</p>
        </div>
      </AppCard>

      <!-- 6. 다음 단계 -->
      <section class="next-step" aria-labelledby="analysis-next-title">
        <div>
          <h2 id="analysis-next-title">이 자기소개서로 면접을 연습해 보세요</h2>
          <p>기업·직무가 자동으로 입력되고, AI 면접관이 작성한 경험을 바탕으로 질문해요.</p>
          <span class="context-count">작성한 문항 {{ numberOfCompletedEntries }}개 · 최대 5개 문항 참고</span>
        </div>
        <div class="next-actions">
          <AppButton size="lg" @click="emit('start-interview')">이 자기소개서로 면접 연습 <template #trailing>↗</template></AppButton>
          <AppButton variant="secondary" on-dark size="lg" @click="emit('edit-resume')">수정하고 다시 분석하기</AppButton>
        </div>
      </section>
      <p class="disclaimer">분석 결과는 참고용이며 실제 기업의 평가나 AI 작성 여부 판정이 아니에요. 면접을 시작하면 질문을 만들기 위해 자기소개서 일부가 OpenAI로 전송돼요.</p>
    </main>
    <AppFooter />
    <RubricGuideDialog :open="guideOpen" :rubric="resumeRubric" title="자기소개서 평가 기준" @close="guideOpen = false" @reliability="openReliabilityFromGuide" />
    <EvaluationReliabilityPanel :open="reliabilityOpen" initial-target="resume" @close="reliabilityOpen = false" />
  </div>
</template>

<style scoped src="../styles/result-page.css"></style>
<style scoped>
.evidence-summary { margin: var(--space-3) 0 0; color: var(--color-text-secondary); font-size: var(--fs-md); line-height: 1.7; word-break: keep-all; }
.evidence-summary strong { color: var(--color-text); font-size: var(--fs-lg); }
.evidence-summary-note { color: var(--color-text-secondary); }
.evidence-guide-link {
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
.evidence-guide-link:hover { color: var(--color-brand-hover); }
.evidence-guide-link:focus-visible { outline: none; border-radius: var(--radius-sm); box-shadow: var(--focus-ring); }
.legacy-note { margin: 0 0 var(--space-3); }
</style>
