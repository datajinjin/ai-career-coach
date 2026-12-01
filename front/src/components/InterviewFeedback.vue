
<script setup>
import { computed, ref, onMounted } from 'vue'
import { requestAPI } from '../services/interviewApi.js'
import AppButton from './common/AppButton.vue'
import AppEmptyState from './common/AppEmptyState.vue'
import AppCard from './common/AppCard.vue'
import AppNotice from './common/AppNotice.vue'
import { isDemoMode } from '../demo/demoMode.js'
import { evaluationReportLines, rubric } from '../services/interviewEvaluation.js'
import { retryReportLines } from '../services/interviewRetry.js'

import {
  loadInterviewFeedback,
  saveInterviewFeedback
} from '../services/interviewDraft.js'

// ==========================================
// 1. 면접 정보
// ==========================================

const props = defineProps({
  company: { type: String, required: true },
  position: { type: String, required: true },
  personality: { type: String, required: true },
  history: {
    type: Array,
    default: () => []
  },
  // 루브릭 평가 결과 (있으면 다운로드에 섹션 추가, 화면의 대표 강점·먼저 보완할 점은 평가 요약 카드가 대신 보여 줌)
  evaluation: {
    type: Object,
    default: null
  },
  // 재도전 기록 (있으면 다운로드에 섹션 추가)
  retryStore: {
    type: Object,
    default: null
  }
})

// 피드백 상태
const feedback = ref(null)
const loading = ref(false)
const errorMessage = ref('')
const downloadError = ref('')

// 피드백 저장 상태 안내
const feedbackStatus = ref('')

// ===== 화면 표시용 정리 =====
// 브라우저에 저장된 옛 피드백 등에 빈 항목이나 배열이 아닌 값이 있어도 화면이 깨지지 않도록,
// 보여 주기 전에만 걸러 냅니다. (저장 데이터와 다운로드 내용은 바꾸지 않습니다.)
const text = value => (typeof value === 'string' ? value.trim() : '')
const list = value => (Array.isArray(value) ? value.map(text).filter(Boolean) : [])
const view = computed(() => {
  const data = feedback.value || {}
  return {
    summary: text(data.summary),
    strengths: list(data.strengths),
    improvements: list(data.improvements),
    jobFit: text(data.jobFit),
    practiceTips: list(data.practiceTips)
  }
})

// ==========================================
// 2. 현재 면접 데이터
// ==========================================

function getSettings() {
  return {
    company: props.company,
    position: props.position,
    personality: props.personality
  }
}

// ==========================================
// 3. 저장된 피드백 먼저 확인
// ==========================================

function restoreFeedback() {
  const saved = loadInterviewFeedback(
    getSettings(),
    props.history
  )

  if (!saved) return false

  feedback.value = saved

  feedbackStatus.value =
    '이전에 만든 피드백을 불러왔어요'

  console.log('추가 API 요청 없이 피드백 복원 완료')

  return true
}

// ==========================================
// 4. AI 종합 피드백 생성
// ==========================================

async function generateFeedback() {
  if (loading.value) return

  loading.value = true
  errorMessage.value = ''
  downloadError.value = ''
  feedbackStatus.value = ''

  try {
    const result = await requestAPI(
      '/api/interview/feedback',
      {
        ...getSettings(),

        history: props.history.map(item => ({
          stage: item.stage,
          question: item.question,
          answer: item.answer
        }))
      }
    )

    const data = result.feedback

    if (
      !data ||
      typeof data.summary !== 'string' ||
      !data.summary.trim() ||
      !Array.isArray(data.strengths) ||
      !Array.isArray(data.improvements) ||
      typeof data.jobFit !== 'string' ||
      !data.jobFit.trim() ||
      !Array.isArray(data.practiceTips)
    ) {
      throw new Error(
        'AI 피드백을 받지 못했어요. 다시 시도해 주세요'
      )
    }

    // 리포트 화면에 표시
    feedback.value = data

    // 생성한 결과를 브라우저에 저장
    const saved = saveInterviewFeedback(
      getSettings(),
      props.history,
      data
    )

    feedbackStatus.value = saved
      ? '피드백을 이 브라우저에 저장했어요'
      : '피드백은 만들었지만 브라우저에 저장하지 못했어요'

    console.log('AI 종합 피드백 생성 완료')

  } catch (error) {
    console.error('AI 피드백 오류:', error)

    errorMessage.value =
      error.message || '피드백을 만들지 못했어요. 다시 시도해 주세요'

  } finally {
    loading.value = false
  }
}

// ==========================================
// 5. 피드백 및 면접 기록 다운로드
// ==========================================

function downloadReport() {
  if (!feedback.value || loading.value) return

  downloadError.value = ''

  try {
    const result = feedback.value
    const lines = []

    const addLine = (text = '') => lines.push(text)

    const addSection = title => {
      addLine('')
      addLine('========================================')
      addLine(title)
      addLine('========================================')
      addLine('')
    }

    // 기본 정보
    // 데모 모드에서만 첫 줄에 데모 표시를 덧붙입니다. (일반 모드의 파일 내용은 그대로)
    if (isDemoMode()) addLine('[데모 샘플 — 가상의 지원자이며 실제 면접 결과가 아닙니다]')
    addLine('AI 취업 코치 (AI CAREER COACH)')
    addLine('AI 면접 종합 분석 리포트')
    addLine('')
    addLine(`생성 일시: ${new Date().toLocaleString('ko-KR')}`)
    addLine(`지원 기업: ${props.company}`)
    addLine(`지원 직무: ${props.position}`)
    addLine(`면접관 성격: ${props.personality}`)
    addLine(`답변 완료: ${props.history.length}개`)

    // 종합 평가
    addSection('01. 종합 평가')
    addLine(result.summary)

    // 잘한 점
    addSection('02. 잘한 점')

    result.strengths.forEach((item, index) => {
      addLine(`${index + 1}. ${item}`)
      addLine('')
    })

    // 보완할 점
    addSection('03. 보완할 점')

    result.improvements.forEach((item, index) => {
      addLine(`${index + 1}. ${item}`)
      addLine('')
    })

    // 직무 연관성
    addSection('04. 직무 연관성 분석')
    addLine(result.jobFit)

    // 연습 방향
    addSection('05. 다음 면접을 위한 연습 방향')

    result.practiceTips.forEach((item, index) => {
      addLine(`${index + 1}. ${item}`)
      addLine('')
    })

    // 전체 면접 기록
    addSection('06. 전체 면접 질문 및 답변 기록')

    props.history.forEach((item, index) => {
      const number = String(index + 1).padStart(2, '0')

      addLine(`QUESTION ${number}`)
      addLine(`면접 단계: ${item.stage || '면접 질문'}`)
      addLine('')
      addLine('[AI 면접관 질문]')
      addLine(item.question)
      addLine('')
      addLine('[지원자 답변]')
      addLine(item.answer)
      addLine('')
      addLine('----------------------------------------')
      addLine('')
    })

    // 문항별 루브릭 평가 (평가가 있을 때만)
    if (props.evaluation) {
      addSection(`07. 문항별 루브릭 평가 (${rubric.status})`)
      evaluationReportLines(props.evaluation, props.history).forEach(line => addLine(line))
    }

    // 재도전 기록 (재도전이 있을 때만)
    const retryLines = props.evaluation && props.retryStore ? retryReportLines(props.retryStore, props.evaluation, props.history) : []
    if (retryLines.length) {
      addSection('08. 재도전 기록')
      retryLines.forEach(line => addLine(line))
    }

    // 안내
    addSection('안내 사항')

    addLine(
      '본 리포트는 AI 모의면접 답변에 대한 참고용 분석입니다.'
    )
    addLine(
      '실제 기업의 채용 평가나 합격 가능성을 의미하지 않습니다.'
    )
    addLine(
      '음성 전달력과 표정 및 자세는 이번 분석에 포함되지 않습니다.'
    )

    // 한글 텍스트 호환
    const content = '\uFEFF' + lines.join('\n')

    const blob = new Blob(
      [content],
      { type: 'text/plain;charset=utf-8' }
    )

    const url = URL.createObjectURL(blob)

    // 안전한 파일명
    const safeCompany = props.company
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, '_')
      .slice(0, 30) || '면접'

    const now = new Date()

    const date = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0')
    ].join('')

    const filename =
      isDemoMode()
        ? `AI취업코치_면접리포트_데모_${safeCompany}_${date}.txt`
        : `AI취업코치_면접리포트_${safeCompany}_${date}.txt`

    // 다운로드
    const link = document.createElement('a')

    link.href = url
    link.download = filename

    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    setTimeout(() => {
      URL.revokeObjectURL(url)
    }, 1000)

  } catch (error) {
    console.error('리포트 다운로드 오류:', error)

    downloadError.value =
      '리포트를 저장하지 못했어요. 다시 시도해 주세요.'
  }
}

// ==========================================
// 6. 컴포넌트 시작
// ==========================================

onMounted(() => {
  // 저장된 피드백이 있으면 API를 호출하지 않음
  const restored = restoreFeedback()

  if (!restored) {
    generateFeedback()
  }
})
</script>

<template>
  <section class="feedback-report" aria-labelledby="feedback-summary-title">
    <!-- 1. 핵심 요약 + 다음 행동 -->
    <AppCard padding="lg" class="summary-card">
      <div class="summary-head">
        <h2 id="feedback-summary-title" class="card-title">종합 평가</h2>
        <AppButton
          v-if="feedback && !loading && !errorMessage"
          variant="secondary"
          size="sm"
          class="download-button"
          @click="downloadReport"
        >
          <span class="download-label">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 3v12"/>
              <path d="m7 10 5 5 5-5"/>
              <path d="M5 17v3h14v-3"/>
            </svg>
            리포트 다운로드
          </span>
        </AppButton>
      </div>

      <div v-if="loading" class="report-loading" role="status">
        <span class="report-spinner" aria-hidden="true"></span>
        <div>
          <strong>AI가 답변을 분석하고 있어요</strong>
          <p>지원동기, 경험, 직무 전문성을 살펴보고 있어요.</p>
        </div>
      </div>

      <AppEmptyState
        v-else-if="errorMessage"
        tone="error"
        title="피드백을 만들지 못했어요"
        :description="errorMessage"
      >
        <template #actions>
          <AppButton @click="generateFeedback">다시 분석하기</AppButton>
        </template>
      </AppEmptyState>

      <template v-else-if="feedback">
        <p class="lead">{{ view.summary || '종합 평가를 받지 못했어요. 아래 세부 내용을 확인해 주세요.' }}</p>
        <div v-if="!evaluation && (view.strengths.length || view.improvements.length)" class="highlights">
          <div v-if="view.strengths.length" class="highlight good">
            <span class="highlight-label">대표 강점</span>
            <p>{{ view.strengths[0] }}</p>
          </div>
          <div v-if="view.improvements.length" class="highlight fix">
            <span class="highlight-label">먼저 보완할 점</span>
            <p>{{ view.improvements[0] }}</p>
          </div>
        </div>
        <p v-if="feedbackStatus" class="saved-status" role="status">
          <span aria-hidden="true">✓</span> {{ feedbackStatus }}
        </p>
        <AppNotice v-if="downloadError" tone="error" class="download-error">{{ downloadError }}</AppNotice>
      </template>

      <div v-if="$slots.actions" class="summary-actions">
        <slot name="actions" />
      </div>
    </AppCard>

    <!-- 2. 상세 -->
    <template v-if="feedback && !loading && !errorMessage">
      <div v-if="view.strengths.length || view.improvements.length" class="detail-grid">
        <AppCard v-if="view.strengths.length" aria-labelledby="feedback-strengths-title">
          <h3 id="feedback-strengths-title" class="card-title small">잘한 점</h3>
          <ol class="number-list">
            <li v-for="(item, index) in view.strengths" :key="'s' + index">{{ item }}</li>
          </ol>
        </AppCard>
        <AppCard v-if="view.improvements.length" aria-labelledby="feedback-improvements-title">
          <h3 id="feedback-improvements-title" class="card-title small">보완할 점</h3>
          <ol class="number-list">
            <li v-for="(item, index) in view.improvements" :key="'i' + index">{{ item }}</li>
          </ol>
        </AppCard>
      </div>

      <AppCard v-if="view.jobFit" class="detail-card" aria-labelledby="feedback-jobfit-title">
        <h3 id="feedback-jobfit-title" class="card-title small">직무 연관성 분석</h3>
        <p class="body-text">{{ view.jobFit }}</p>
      </AppCard>

      <AppCard v-if="view.practiceTips.length" class="detail-card" aria-labelledby="feedback-tips-title">
        <h3 id="feedback-tips-title" class="card-title small">다음 면접을 위한 연습 방향</h3>
        <ol class="number-list">
          <li v-for="(tip, index) in view.practiceTips" :key="'t' + index">{{ tip }}</li>
        </ol>
      </AppCard>

      <p class="report-disclaimer">
        답변 내용만 분석한 참고용 결과이며, 실제 채용 평가나 합격 가능성을 뜻하지 않아요.
        음성 전달력과 표정·자세는 이 분석에 포함되지 않아요.
      </p>
    </template>
  </section>
</template>

<style scoped>
/* AI 답변 분석 — 값은 global.css의 토큰만 사용합니다. */
.feedback-report { min-width: 0; }
.summary-card.app-card { border-color: var(--color-brand-border); }
.summary-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
}
.card-title { margin: 0; font-size: var(--fs-2xl); letter-spacing: -.5px; }
.card-title.small { margin-bottom: var(--space-4); font-size: var(--fs-xl); }
.download-label { display: inline-flex; align-items: center; gap: var(--space-2); }

.lead {
  max-width: 45em;
  margin: 0;
  font-size: var(--fs-lg);
  line-height: 1.85;
  white-space: pre-wrap;
  word-break: keep-all;
  overflow-wrap: anywhere;
}
.highlights {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
  margin-top: var(--space-5);
}
.highlight {
  padding: var(--space-4) var(--space-5);
  border-radius: var(--radius-md);
}
.highlight.good { background: var(--color-success-subtle); }
.highlight.fix { background: var(--color-warning-subtle); }
.highlight-label {
  display: block;
  margin-bottom: var(--space-1);
  font-size: var(--fs-xs);
  font-weight: var(--fw-bold);
}
.highlight.good .highlight-label { color: var(--color-success); }
.highlight.fix .highlight-label { color: var(--color-warning); }
.highlight p {
  margin: 0;
  color: var(--color-text);
  font-size: var(--fs-md);
  line-height: 1.8;
  word-break: keep-all;
  overflow-wrap: anywhere;
}
.saved-status {
  margin: var(--space-4) 0 0;
  color: var(--color-text-muted);
  font-size: var(--fs-xs);
}
.saved-status span { color: var(--color-success); font-weight: var(--fw-bold); }
.download-error { margin-top: var(--space-3); }
.summary-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin-top: var(--space-6);
  padding-top: var(--space-6);
  border-top: 1px solid var(--color-border);
}

.report-loading {
  display: flex;
  align-items: flex-start;
  gap: var(--space-4);
  padding: var(--space-4) 0;
}
.report-loading strong { display: block; font-size: var(--fs-lg); }
.report-loading p { margin: var(--space-1) 0 0; color: var(--color-text-secondary); font-size: var(--fs-sm); line-height: 1.7; }
.report-spinner {
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  margin-top: 2px;
  border: 3px solid var(--color-brand-subtle);
  border-top-color: var(--color-brand);
  border-radius: var(--radius-circle);
  animation: feedback-spin .9s linear infinite;
}
@keyframes feedback-spin { to { transform: rotate(360deg); } }

.detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-5);
  margin-top: var(--space-5);
  align-items: start;
}
.detail-card { margin-top: var(--space-5); }
.number-list {
  display: grid;
  gap: var(--space-3);
  margin: 0;
  padding-left: var(--space-5);
  color: var(--color-text-secondary);
  font-size: var(--fs-md);
  line-height: 1.8;
  word-break: keep-all;
  overflow-wrap: anywhere;
}
.number-list li::marker { color: var(--color-brand); font-weight: var(--fw-bold); }
.body-text {
  max-width: 45em;
  margin: 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-md);
  line-height: 1.85;
  white-space: pre-wrap;
  word-break: keep-all;
  overflow-wrap: anywhere;
}
.report-disclaimer {
  margin: var(--space-4) 0 0;
  color: var(--color-text-muted);
  font-size: var(--fs-xs);
  line-height: 1.8;
}

@media (max-width: 720px) {
  .highlights,
  .detail-grid { grid-template-columns: minmax(0, 1fr); }
  .summary-actions { flex-direction: column; }
  .summary-actions > * { width: 100%; }
}
@media (max-width: 520px) {
  .summary-head { flex-wrap: wrap; }
  .lead { font-size: var(--fs-base); }
}
@media (prefers-reduced-motion: reduce) {
  .report-spinner { animation-duration: 2s; }
}
</style>
