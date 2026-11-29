
<script setup>
import { ref, onMounted } from 'vue'
import { requestAPI } from '../services/interviewApi.js'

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
    '이전에 생성한 AI 종합 피드백을 불러왔습니다'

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
        'AI 피드백 결과를 확인할 수 없습니다'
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
      ? 'AI 종합 피드백이 브라우저에 저장되었습니다'
      : '피드백은 생성되었지만 브라우저에 저장하지 못했습니다'

    console.log('AI 종합 피드백 생성 완료')

  } catch (error) {
    console.error('AI 피드백 오류:', error)

    errorMessage.value =
      error.message || '피드백 생성에 실패했습니다'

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
      '리포트를 저장하지 못했습니다. 다시 시도해 주세요.'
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
        <span class="report-eyebrow">
          INTERVIEW.AI / FEEDBACK REPORT
        </span>

        <h2>AI 면접 분석 리포트</h2>

        <p>
          면접 답변을 바탕으로 강점과 개선 방향을
          분석한 결과입니다
        </p>
      </div>

      <div class="report-symbol">AI</div>
    </div>

    <!-- 기본 정보 -->
    <div class="report-meta">
      <div>
        <span>COMPANY</span>
        <strong>{{ company }}</strong>
      </div>

      <div>
        <span>POSITION</span>
        <strong>{{ position }}</strong>
      </div>

      <div>
        <span>ANSWERED</span>
        <strong>{{ history.length }}개 답변</strong>
      </div>
    </div>

    <!-- 분석 중 -->
    <div
      v-if="loading"
      class="report-loading"
      role="status"
    >
      <div class="report-spinner"></div>

      <h3>AI가 면접 답변을 분석하고 있습니다</h3>

      <p>
        지원동기와 경험, 직무 전문성 등을
        종합적으로 살펴보고 있습니다
      </p>
    </div>

    <!-- 오류 화면 -->
    <div
      v-else-if="errorMessage"
      class="report-error"
      role="alert"
    >
      <h3>피드백을 생성하지 못했습니다</h3>

      <p>{{ errorMessage }}</p>

      <button
        type="button"
        class="retry-button"
        @click="generateFeedback"
      >
        다시 분석하기
      </button>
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
            AI 종합 피드백과 전체 질문·답변 기록을
            하나의 파일로 저장할 수 있습니다
          </p>
        </div>

        <button
          type="button"
          class="download-button"
          @click="downloadReport"
        >
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M12 3v12"/>
            <path d="m7 10 5 5 5-5"/>
            <path d="M5 17v3h14v-3"/>
          </svg>

          <span>리포트 다운로드</span>
        </button>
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
        <span class="section-eyebrow">
          01 / OVERVIEW
        </span>

        <h3>종합 평가</h3>

        <p>{{ feedback.summary }}</p>
      </section>

      <!-- 잘한 점과 보완점 -->
      <div class="analysis-grid">

        <section class="analysis-card">
          <div class="analysis-card-heading">
            <span class="section-eyebrow">
              02 / STRENGTHS
            </span>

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
            <span class="section-eyebrow">
              03 / IMPROVEMENTS
            </span>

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
        <span class="section-eyebrow">
          04 / JOB RELEVANCE
        </span>

        <h3>직무 연관성 분석</h3>

        <p>{{ feedback.jobFit }}</p>
      </section>

      <!-- 연습 방법 -->
      <section class="practice-section">
        <span class="section-eyebrow">
          05 / NEXT STEPS
        </span>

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
        본 리포트는 AI 모의면접 답변에 대한 참고용 분석이며,
        실제 기업의 채용 평가나 합격 가능성을 나타내지 않습니다.
        음성 전달력과 표정·자세는 이번 분석에 포함되지 않습니다.
      </p>
    </div>

  </section>
</template>

<style scoped>
/* 리포트 전체 */

.feedback-report {
  margin-top: 25px;
  background: #fff;
  border: 1px solid #e5e5e5;
  border-radius: 8px;
  overflow: hidden;
}

/* 리포트 헤더 */

.report-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 25px;
  padding: 36px 40px;
  background: #111;
  color: #fff;
}

.report-eyebrow,
.section-eyebrow {
  display: block;
  font-size: 10px;
  font-weight: bold;
  letter-spacing: 1.8px;
}

.report-eyebrow {
  color: #aaa;
}

.report-heading h2 {
  margin: 15px 0 10px;
  font-size: 29px;
  letter-spacing: -1px;
}

.report-heading p {
  margin: 0;
  color: #bbb;
  font-size: 13px;
  line-height: 1.8;
}

.report-symbol {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 66px;
  height: 66px;
  border: 1px solid #555;
  border-radius: 50%;
  color: #fff;
  font-size: 20px;
  font-weight: bold;
}

/* 기본 정보 */

.report-meta {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
  padding: 25px 40px;
  border-bottom: 1px solid #eee;
}

.report-meta div {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.report-meta span {
  color: #999;
  font-size: 10px;
  font-weight: bold;
  letter-spacing: 1px;
}

.report-meta strong {
  font-size: 13px;
  color: #222;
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
  border: 1px solid #e5e5e5;
  border-radius: 5px;
  background: #fafafa;
  color: #555;
  font-size: 12px;
  line-height: 1.6;
}

.saved-icon {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  border-radius: 50%;
  background: #111;
  color: #fff;
  font-size: 12px;
}

/* 다운로드 영역 */

.download-panel {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 25px;
  padding: 22px;
  margin-bottom: 28px;
  background: #f7f7f7;
  border: 1px solid #ececec;
  border-radius: 6px;
}

.download-description {
  min-width: 0;
}

.download-description strong {
  font-size: 14px;
  color: #111;
}

.download-description p {
  margin: 9px 0 0;
  color: #777;
  font-size: 12px;
  line-height: 1.8;
}

.download-button {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
  min-height: 45px;
  padding: 13px 18px;
  border: none;
  border-radius: 4px;
  background: #111;
  color: #fff;
  font-size: 12px;
  font-weight: bold;
  cursor: pointer;
}

.download-button:hover {
  background: #333;
}

.download-error {
  margin: 0 0 20px;
  padding: 13px;
  background: #fff3f3;
  color: #b42318;
  font-size: 12px;
  border-radius: 4px;
}

/* 분석 결과 */

.section-eyebrow {
  color: #999;
}

.report-content h3 {
  margin: 13px 0 20px;
  font-size: 21px;
  color: #111;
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
  color: #444;
  font-size: 14px;
  line-height: 2;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.job-section,
.practice-section {
  border-top: 1px solid #eee;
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
  background: #f8f8f8;
  border: 1px solid #efefef;
  border-radius: 6px;
}

.analysis-card-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.card-icon {
  font-size: 24px;
  color: #555;
}

.analysis-item {
  display: flex;
  align-items: flex-start;
  gap: 13px;
  padding: 15px 0;
  border-top: 1px solid #e5e5e5;
}

.item-number {
  padding-top: 3px;
  color: #999;
  font-size: 11px;
  font-weight: bold;
}

.analysis-item p {
  flex: 1;
  min-width: 0;
  margin: 0;
  color: #444;
  font-size: 13px;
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
  border-top: 1px solid #eee;
}

.practice-number {
  color: #777;
  font-size: 17px;
  font-weight: bold;
}

.practice-item p {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 14px;
  line-height: 1.9;
  color: #444;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.report-disclaimer {
  padding-top: 20px;
  border-top: 1px solid #eee;
  color: #999;
  font-size: 11px;
  line-height: 1.8;
}

/* 로딩 및 오류 */

.report-loading,
.report-error {
  padding: 75px 30px;
  text-align: center;
}

.report-loading h3,
.report-error h3 {
  font-size: 18px;
}

.report-loading p,
.report-error p {
  color: #888;
  font-size: 13px;
  line-height: 1.8;
}

.report-spinner {
  width: 34px;
  height: 34px;
  margin: 0 auto 22px;
  border: 3px solid #eee;
  border-top-color: #111;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.retry-button {
  margin-top: 20px;
  padding: 13px 22px;
  background: #111;
  color: #fff;
  border: none;
  border-radius: 4px;
  font-weight: bold;
  cursor: pointer;
}

.retry-button:hover {
  background: #333;
}

/* 모바일 화면 */

@media (max-width: 650px) {
  .report-heading,
  .report-content,
  .report-meta {
    padding: 25px;
  }

  .report-heading h2 {
    font-size: 24px;
  }

  .report-symbol {
    width: 48px;
    height: 48px;
    font-size: 15px;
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
