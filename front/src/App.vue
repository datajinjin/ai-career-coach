<script setup>
import { ref } from 'vue'
import InterviewFlow from './components/InterviewFlow.vue'
import CareerCoachHome from './components/CareerCoachHome.vue'
import ResumeCoachView from './components/ResumeCoachView.vue'
import ResumeAnalysisResultView from './components/ResumeAnalysisResultView.vue'
import ResumeEditView from './components/ResumeEditView.vue'
import ResumeEditResultView from './components/ResumeEditResultView.vue'

// 화면: coach(홈), resume(작성), analysis(별도 분석 결과),
//       resume-edit(첨삭 작성), edit-result(첨삭 결과), interview(면접)
const currentPage = ref('coach')
const analysisResult = ref(null)
const editResult = ref(null)
const interviewResumeContext = ref(null)

function openResume() {
  currentPage.value = 'resume'
  window.scrollTo(0, 0)
}

function openResumeEdit() {
  currentPage.value = 'resume-edit'
  window.scrollTo(0, 0)
}

function handleEditComplete(result) {
  editResult.value = result
  currentPage.value = 'edit-result'
  window.scrollTo(0, 0)
}

function handleAnalysisComplete(result) {
  analysisResult.value = result
  currentPage.value = 'analysis'
  window.scrollTo(0, 0)
}

// 홈에서 시작하는 기존 일반 면접에는 자기소개서를 전달하지 않습니다.
function openInterview() {
  interviewResumeContext.value = null
  currentPage.value = 'interview'
  window.scrollTo(0, 0)
}

// 분석 결과 화면에서 선택한 자기소개서를 면접에 전달합니다.
function openResumeInterview() {
  if (!analysisResult.value) return
  const result = analysisResult.value
  interviewResumeContext.value = {
    company: result.company,
    position: result.position,
    selectedEntryId: result.selectedEntryId,
    entries: result.entries
  }
  currentPage.value = 'interview'
  window.scrollTo(0, 0)
}

function goToCoachHome() {
  currentPage.value = 'coach'
  window.scrollTo(0, 0)
}
</script>

<template>
  <CareerCoachHome
    v-if="currentPage === 'coach'"
    :resume-ready="true"
    @open-interview="openInterview"
    @open-resume="openResume"
    @open-resume-edit="openResumeEdit"
  />

  <ResumeCoachView
    v-else-if="currentPage === 'resume'"
    @back="goToCoachHome"
    @analysis-complete="handleAnalysisComplete"
  />

  <ResumeAnalysisResultView
    v-else-if="currentPage === 'analysis' && analysisResult"
    :result="analysisResult"
    @edit-resume="openResume"
    @start-interview="openResumeInterview"
    @back="goToCoachHome"
  />

  <ResumeEditView
    v-else-if="currentPage === 'resume-edit'"
    @back="goToCoachHome"
    @edit-complete="handleEditComplete"
  />

  <ResumeEditResultView
    v-else-if="currentPage === 'edit-result' && editResult"
    :result="editResult"
    @edit-again="openResumeEdit"
    @open-analysis="openResume"
    @back="goToCoachHome"
  />

  <div v-else-if="currentPage === 'interview'" class="interview-container">
    <button type="button" class="coach-home-button" @click="goToCoachHome">
      ← 홈
    </button>
    <InterviewFlow :resume-context="interviewResumeContext" />
  </div>
</template>

<style scoped>
.interview-container { min-height: 100vh; background: var(--color-surface); }
.coach-home-button {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 1000;
  padding: 12px 18px;
  background: var(--color-surface-dark);
  color: var(--color-text-on-dark);
  border: 1px solid var(--color-border-dark);
  border-radius: var(--radius-md);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  cursor: pointer;
  box-shadow: var(--shadow-md);
  transition: background .2s;
}
.coach-home-button:hover { background: var(--color-surface-dark-raised); }
@media (max-width: 760px) {
  .coach-home-button { right: 12px; bottom: 12px; padding: 10px 13px; font-size: var(--fs-xs); }
}
</style>
