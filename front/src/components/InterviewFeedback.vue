
<script setup>
import { ref, onMounted } from 'vue'
import { requestAPI } from '../services/interviewApi.js'
import AppButton from './common/AppButton.vue'
import AppEmptyState from './common/AppEmptyState.vue'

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
  }
})

// 피드백 상태
const feedback = ref(null)
const loading = ref(false)
const errorMessage = ref('')
const downloadError = ref('')

// 피드백 저장 상태 안내
const feedbackStatus = ref('')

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
    addLine('INTERVIEW.AI')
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
      .slice(0, 30) || 'INTERVIEW'

    const now = new Date()

    const date = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0')
    ].join('')

    const filename =
      `INTERVIEW_AI_${safeCompany}_${date}.txt`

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
  <section class="feedback-report">

    <!-- 리포트 헤더 -->
    <div class="report-heading">
      <div>
        <h2>AI 답변 분석</h2>

        <p>
          답변을 바탕으로 강점과 보완할 점을 정리했어요.
        </p>
      </div>

      <div class="report-symbol">AI</div>
    </div>

    <!-- 분석 중 -->
    <div
      v-if="loading"
      class="report-loading"
      role="status"
    >
      <div class="report-spinner"></div>

      <h3>AI가 답변을 분석하고 있어요</h3>

      <p>
        지원동기, 경험, 직무 전문성을 살펴보고 있어요.
      </p>
    </div>

    <!-- 오류 화면 -->
    <div v-else-if="errorMessage" class="report-error">
      <AppEmptyState tone="error" title="피드백을 만들지 못했어요" :description="errorMessage">
        <template #actions>
          <AppButton @click="generateFeedback">다시 분석하기</AppButton>
        </template>
      </AppEmptyState>
    </div>

    <!-- 최종 리포트 -->
    <div v-else-if="feedback" class="report-content">

      <!-- 저장 상태 -->
      <div
        v-if="feedbackStatus"
        class="saved-feedback-notice"
        role="status"
      >
        <span class="saved-icon">✓</span>
        <span>{{ feedbackStatus }}</span>
      </div>

      <!-- 다운로드 영역 -->
      <div class="download-panel">
        <div class="download-description">
          <strong>면접 결과 보관하기</strong>

          <p>
            피드백과 전체 질문·답변 기록을
            파일 하나로 저장해요.
          </p>
        </div>

        <AppButton class="download-button" @click="downloadReport">
          <span class="download-label">
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M12 3v12"/>
              <path d="m7 10 5 5 5-5"/>
              <path d="M5 17v3h14v-3"/>
            </svg>
            리포트 다운로드
          </span>
        </AppButton>
      </div>

      <p
        v-if="downloadError"
        class="download-error"
        role="alert"
      >
        {{ downloadError }}
      </p>

      <!-- 종합 평가 -->
      <section class="summary-section">

        <h3>종합 평가</h3>

        <p>{{ feedback.summary }}</p>
      </section>

      <!-- 잘한 점과 보완점 -->
      <div class="analysis-grid">

        <section class="analysis-card">
          <div class="analysis-card-heading">

            <span class="card-icon">+</span>
          </div>

          <h3>잘한 점</h3>

          <div
            v-for="(item, index) in feedback.strengths"
            :key="'strength-' + index"
            class="analysis-item"
          >
            <span class="item-number">
              {{ String(index + 1).padStart(2, '0') }}
            </span>

            <p>{{ item }}</p>
          </div>
        </section>

        <section class="analysis-card">
          <div class="analysis-card-heading">

            <span class="card-icon">↗</span>
          </div>

          <h3>보완할 점</h3>

          <div
            v-for="(item, index) in feedback.improvements"
            :key="'improvement-' + index"
            class="analysis-item"
          >
            <span class="item-number">
              {{ String(index + 1).padStart(2, '0') }}
            </span>

            <p>{{ item }}</p>
          </div>
        </section>
      </div>

      <!-- 직무 연관성 -->
      <section class="job-section">

        <h3>직무 연관성 분석</h3>

        <p>{{ feedback.jobFit }}</p>
      </section>

      <!-- 연습 방법 -->
      <section class="practice-section">

        <h3>다음 면접을 위한 연습 방향</h3>

        <div
          v-for="(tip, index) in feedback.practiceTips"
          :key="'tip-' + index"
          class="practice-item"
        >
          <span class="practice-number">
            {{ String(index + 1).padStart(2, '0') }}
          </span>

          <p>{{ tip }}</p>
        </div>
      </section>

      <p class="report-disclaimer">
        답변 내용만 분석한 참고용 결과이며, 실제 채용 평가나 합격 가능성을 뜻하지 않아요.
        음성 전달력과 표정·자세는 포함되지 않아요.
      </p>
    </div>

  </section>
</template>

<style scoped>
/* 리포트 전체 */

.feedback-report {
  margin-top: 25px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

/* 리포트 헤더 */

.report-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 25px;
  padding: 36px 40px;
  background: var(--color-surface-dark);
  color: var(--color-text-on-dark);
}

.report-eyebrow,
.section-eyebrow {
  display: block;
  font-size: var(--fs-2xs);
  font-weight: var(--fw-bold);
  letter-spacing: 1.8px;
}

.report-eyebrow {
  color: var(--color-text-muted);
}

.report-heading h2 {
  margin: 15px 0 10px;
  font-size: var(--fs-4xl);
  letter-spacing: -1px;
}

.report-heading p {
  margin: 0;
  color: var(--color-text-on-dark-muted);
  font-size: var(--fs-md);
  line-height: 1.8;
}

.report-symbol {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 66px;
  height: 66px;
  border: 1px solid var(--color-border-dark);
  border-radius: var(--radius-circle);
  color: var(--color-text-on-dark);
  font-size: var(--fs-2xl);
  font-weight: var(--fw-bold);
}

/* 기본 정보 */

.report-meta {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
  padding: 25px 40px;
  border-bottom: 1px solid var(--color-border);
}

.report-meta div {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.report-meta span {
  color: var(--color-text-muted);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-bold);
  letter-spacing: 1px;
}

.report-meta strong {
  font-size: var(--fs-md);
  color: var(--color-text);
  overflow-wrap: anywhere;
}

.report-content {
  padding: 35px 40px 40px;
}

/* 저장 상태 표시 */

.saved-feedback-notice {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 14px 17px;
  margin-bottom: 22px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-muted);
  color: var(--color-text-secondary);
  font-size: var(--fs-sm);
  line-height: 1.6;
}

.saved-icon {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  border-radius: var(--radius-circle);
  background: var(--color-surface-dark);
  color: var(--color-text-on-dark);
  font-size: var(--fs-sm);
}

/* 다운로드 영역 */

.download-panel {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 25px;
  padding: 22px;
  margin-bottom: 28px;
  background: var(--color-bg);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.download-description {
  min-width: 0;
}

.download-description strong {
  font-size: var(--fs-base);
  color: var(--color-text);
}

.download-description p {
  margin: 9px 0 0;
  color: var(--color-text-muted);
  font-size: var(--fs-sm);
  line-height: 1.8;
}



.download-error {
  margin: 0 0 20px;
  padding: 13px;
  background: var(--color-error-subtle);
  color: var(--color-error);
  font-size: var(--fs-sm);
  border-radius: var(--radius-sm);
}

/* 분석 결과 */

.section-eyebrow {
  color: var(--color-text-muted);
}

.report-content h3 {
  margin: 13px 0 20px;
  font-size: var(--fs-2xl);
  color: var(--color-text);
  letter-spacing: -0.6px;
}

.summary-section,
.job-section,
.practice-section {
  padding: 30px 0;
}

.summary-section {
  padding-top: 5px;
}

.summary-section p,
.job-section p {
  margin: 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-base);
  line-height: 2;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.job-section,
.practice-section {
  border-top: 1px solid var(--color-border);
}

/* 강점 및 보완점 */

.analysis-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin: 12px 0 30px;
}

.analysis-card {
  min-width: 0;
  padding: 26px;
  background: var(--color-bg);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.analysis-card-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.card-icon {
  font-size: var(--fs-3xl);
  color: var(--color-text-secondary);
}

.analysis-item {
  display: flex;
  align-items: flex-start;
  gap: 13px;
  padding: 15px 0;
  border-top: 1px solid var(--color-border);
}

.item-number {
  padding-top: 3px;
  color: var(--color-text-muted);
  font-size: var(--fs-xs);
  font-weight: var(--fw-bold);
}

.analysis-item p {
  flex: 1;
  min-width: 0;
  margin: 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-md);
  line-height: 1.9;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

/* 연습 방향 */

.practice-item {
  display: flex;
  align-items: flex-start;
  gap: 20px;
  padding: 17px 0;
  border-top: 1px solid var(--color-border);
}

.practice-number {
  color: var(--color-text-muted);
  font-size: var(--fs-lg);
  font-weight: var(--fw-bold);
}

.practice-item p {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: var(--fs-base);
  line-height: 1.9;
  color: var(--color-text-secondary);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.report-disclaimer {
  padding-top: 20px;
  border-top: 1px solid var(--color-border);
  color: var(--color-text-muted);
  font-size: var(--fs-xs);
  line-height: 1.8;
}

/* 로딩 및 오류 */

.report-loading {
  padding: 75px 30px;
  text-align: center;
}

.report-error {
  padding: var(--space-8) var(--space-6);
}

.download-button {
  flex-shrink: 0;
}

.download-label {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.report-loading h3 {
  font-size: var(--fs-xl);
}

.report-loading p {
  color: var(--color-text-muted);
  font-size: var(--fs-md);
  line-height: 1.8;
}

.report-spinner {
  width: 34px;
  height: 34px;
  margin: 0 auto 22px;
  border: 3px solid var(--color-border);
  border-top-color: var(--color-border-emphasis);
  border-radius: var(--radius-circle);
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}



/* 모바일 화면 */

@media (max-width: 650px) {
  .report-heading,
  .report-content,
  .report-meta {
    padding: 25px;
  }

  .report-heading h2 {
    font-size: var(--fs-3xl);
  }

  .report-symbol {
    width: 48px;
    height: 48px;
    font-size: var(--fs-lg);
  }

  .analysis-grid {
    grid-template-columns: 1fr;
  }

  .report-meta {
    grid-template-columns: 1fr;
  }

  .download-panel {
    flex-direction: column;
    align-items: stretch;
  }

  .download-button {
    width: 100%;
  }
}
</style>
