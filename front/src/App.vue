<script setup>
import { computed, onMounted, ref } from 'vue'
import InterviewFlow from './components/InterviewFlow.vue'
import CareerCoachHome from './components/CareerCoachHome.vue'
import ResumeCoachView from './components/ResumeCoachView.vue'
import ResumeAnalysisResultView from './components/ResumeAnalysisResultView.vue'
import ResumeEditView from './components/ResumeEditView.vue'
import ResumeEditResultView from './components/ResumeEditResultView.vue'
import AppDemoBanner from './components/common/AppDemoBanner.vue'
import { DEMO_STORAGE_PREFIX, isDemoMode } from './demo/demoMode.js'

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
// (데모 모드에서는 샘플 시나리오의 자기소개서로 면접을 시작합니다)
function openInterview() {
  if (demo) {
    openDemoInterview()
    return
  }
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

// ===== 데모 모드 (일반 모드에서는 아래 코드가 아무 일도 하지 않습니다) =====
const demo = isDemoMode()
const demoScenario = ref(null)
const DEMO_LANDING_KEY = `${DEMO_STORAGE_PREFIX}landing`

const demoStep = computed(() => {
  if (currentPage.value === 'resume-edit' || currentPage.value === 'edit-result') return 'edit'
  if (currentPage.value === 'interview') return 'interview'
  if (currentPage.value === 'resume' || currentPage.value === 'analysis') return 'analysis'
  return ''
})

async function openDemoInterview() {
  const { demoResumeContext, loadDemoScenario } = await import(/* webpackChunkName: "demo" */ './demo/demoData.js')
  interviewResumeContext.value = demoResumeContext(await loadDemoScenario())
  currentPage.value = 'interview'
  window.scrollTo(0, 0)
}

function navigateDemo(step) {
  if (step === 'analysis') openResume()
  else if (step === 'edit') openResumeEdit()
  else if (step === 'interview') openDemoInterview()
}

onMounted(async () => {
  if (!demo) return
  document.title = `${document.title} (데모)`
  const { loadDemoScenario, seedDemoResume } = await import(/* webpackChunkName: "demo" */ './demo/demoData.js')
  demoScenario.value = await loadDemoScenario()
  try {
    seedDemoResume(demoScenario.value)
    // "샘플로 체험하기"로 들어온 직후에는 자기소개서 분석부터 시작합니다.
    if (window.sessionStorage.getItem(DEMO_LANDING_KEY) === 'resume') {
      window.sessionStorage.removeItem(DEMO_LANDING_KEY)
      openResume()
    }
  } catch (error) {
    console.error('데모 준비 오류:', error)
  }
})
</script>

<template>
  <AppDemoBanner
    v-if="demo"
    :current="demoStep"
    navigable
    @navigate="navigateDemo"
  />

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
    <InterviewFlow :resume-context="interviewResumeContext" @home="goToCoachHome" @open-resume="openResume" />
  </div>
</template>

<style scoped>
.interview-container { min-height: 100vh; background: var(--color-surface); }
</style>
