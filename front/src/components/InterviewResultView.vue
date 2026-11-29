<script setup>
import InterviewFeedback from './InterviewFeedback.vue'
import AppButton from './common/AppButton.vue'
import PostureFeedback from './PostureFeedback.vue'
import FaceExpressionFeedback from './FaceExpressionFeedback.vue'

// 면접의 기존 정보와 새 표정 분석 데이터를 같은 결과 화면에 전달합니다.
defineProps({
  company: { type: String, default: '' },
  position: { type: String, default: '' },
  personality: { type: String, default: '' },
  history: { type: Array, default: () => [] },
  expressionSummary: { type: Object, default: null },
  expressionSessionId: { type: String, default: '' }
})

const emit = defineEmits(['back', 'home'])
</script>

<template>
  <div class="result-window">
    <div class="result-container">
      <!-- 화면 제목 -->
      <header class="result-header">
        <div class="header-info">
          <h1>AI 면접 종합 결과</h1>
          <p>답변 피드백과 자세·표정 분석 결과예요.</p>
        </div>
      </header>

      <!-- 면접 정보 -->
      <section class="interview-info" aria-label="면접 기본 정보">
        <div class="info-item">
          <span>지원 기업</span>
          <strong>{{ company }}</strong>
        </div>
        <div class="info-item">
          <span>지원 직무</span>
          <strong>{{ position }}</strong>
        </div>
        <div class="info-item">
          <span>면접관 성격</span>
          <strong>{{ personality }}</strong>
        </div>
        <div class="info-item">
          <span>답변 수</span>
          <strong>{{ history.length }}개</strong>
        </div>
      </section>

      <!-- 01. 기존 AI 답변 피드백 -->
      <section class="report-section feedback-section" aria-label="AI 답변 분석">
        <InterviewFeedback
          :company="company"
          :position="position"
          :personality="personality"
          :history="history"
        />
      </section>

      <!-- 02. 기존 얼굴·자세 피드백 -->
      <section class="report-section posture-section" aria-label="카메라 및 자세 분석">
        <PostureFeedback
          :company="company"
          :position="position"
          :personality="personality"
          :history="history"
          :active="true"
        />
      </section>

      <!-- 03. 표정 분석: 별도 창이 아니라 동일한 결과 컨테이너에 배치 -->
      <section class="report-section expression-section" aria-label="표정 및 얼굴 움직임 분석">
        <FaceExpressionFeedback
          embedded
          :summary="expressionSummary"
          :session-id="expressionSessionId"
        />
      </section>

      <!-- 마지막: 모든 분석 섹션이 끝난 뒤에 두 개의 복귀 버튼 -->
      <footer class="result-footer">
        <div class="footer-info">
          <strong>분석이 끝났어요</strong>
          <p>피드백을 참고해 다시 연습해 보세요.</p>
        </div>
        <div class="footer-actions">
          <AppButton variant="secondary" @click="emit('back')">
            면접 종료 화면으로
          </AppButton>
          <AppButton @click="emit('home')">
            처음 화면으로
          </AppButton>
        </div>
      </footer>
    </div>
  </div>
</template>

<style scoped>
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

/* 세 리포트와 종료 버튼의 폭을 동일하게 유지하는 단 하나의 컨테이너 */
.result-container {
  box-sizing: border-box;
  width: min(100%, 1160px);
  margin: 0 auto;
  padding: 44px 30px 70px;
}

.result-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding-bottom: 26px;
  border-bottom: 1px solid var(--color-border-strong);
}

.eyebrow {
  display: block;
  color: var(--color-text-muted);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-bold);
  letter-spacing: 2px;
}

.result-header h1 {
  margin: 12px 0;
  font-size: var(--fs-4xl);
  font-weight: var(--fw-bold);
  letter-spacing: -1px;
  color: var(--color-text);
}

.result-header p {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--fs-md);
  line-height: 1.8;
}

.interview-info {
  box-sizing: border-box;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px;
  width: 100%;
  margin-top: 28px;
  padding: 24px 28px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.info-item { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.info-item + .info-item { padding-left: 22px; border-left: 1px solid var(--color-border); }
@media (max-width: 850px) { .info-item + .info-item { padding-left: 0; border-left: none; } }
.info-item span { color: var(--color-text-muted); font-size: var(--fs-2xs); font-weight: var(--fw-bold); letter-spacing: 1px; }
.info-item strong { color: var(--color-text); font-size: var(--fs-md); font-weight: var(--fw-semibold); overflow-wrap: anywhere; }

/* 답변 / 자세 / 표정 분석 모두 이 공통 블록의 크기와 간격 사용 */
.report-section {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  margin: 28px 0 0;
}

.report-section :deep(*) { box-sizing: border-box; }
/* 내부 컴포넌트가 고정된 너비나 바깥 여백을 사용해도 중앙 폭을 벗어나지 않도록 */
.report-section :deep(.posture-report) { width: 100%; max-width: 100%; margin: 0; }
.report-section :deep(.expression-report-block) { width: 100%; max-width: 100%; margin: 0; }
.report-section :deep(.expression-report-panel) { max-width: 100%; }

.result-footer {
  box-sizing: border-box;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 25px;
  width: 100%;
  margin-top: 28px;
  padding: 28px 30px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.footer-info strong { display: block; font-size: var(--fs-lg); font-weight: var(--fw-bold); }
.footer-info p { margin: 9px 0 0; color: var(--color-text-muted); font-size: var(--fs-sm); line-height: 1.8; }
.footer-actions { display: flex; flex-shrink: 0; gap: 10px; }

@media (max-width: 760px) {
  .result-container { padding: 24px 15px 45px; }
  .result-header h1 { font-size: var(--fs-3xl); }
  .interview-info { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 22px; padding: 22px; }
  .result-footer { flex-direction: column; align-items: stretch; padding: 24px; }
  .footer-actions { flex-direction: column; }
  .footer-actions > * { width: 100%; }
}
</style>
