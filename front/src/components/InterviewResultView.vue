<script setup>
import AppDemoTag from './common/AppDemoTag.vue'
import { isDemoMode } from '../demo/demoMode.js'
import AppDemoBanner from './common/AppDemoBanner.vue'
import { computed, ref } from 'vue'
import InterviewFeedback from './InterviewFeedback.vue'
import AppButton from './common/AppButton.vue'
import PostureFeedback from './PostureFeedback.vue'
import FaceExpressionFeedback from './FaceExpressionFeedback.vue'

const demo = isDemoMode()

// 면접의 기존 정보와 표정 분석 데이터를 같은 결과 화면에 전달합니다.
const props = defineProps({
  company: { type: String, default: '' },
  position: { type: String, default: '' },
  personality: { type: String, default: '' },
  history: { type: Array, default: () => [] },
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

      <!-- 1. AI 답변 분석: 핵심 요약 → 상세 -->
      <InterviewFeedback
        class="report-section"
        :company="company"
        :position="position"
        :personality="personality"
        :history="history"
      >
        <template #actions>
          <AppButton size="lg" @click="emit('open-resume')">
            자소서 보완하러 가기
            <template #trailing>↗</template>
          </AppButton>
          <AppButton variant="secondary" size="lg" @click="emit('home')">다시 면접 보기</AppButton>
        </template>
      </InterviewFeedback>

      <!-- 2. 질문·답변 기록 -->
      <section v-if="records.length" class="report-section card" aria-labelledby="report-records-title">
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

      <!-- 3. 참고 지표: 자세·표정 -->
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

      <!-- 4. 다음 행동 -->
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
