<script setup>
import { ref, computed, onMounted } from 'vue'

import InterviewSetup from './InterviewSetup.vue'
import InterviewRoom from './InterviewRoom.vue'

import {
  saveInterviewSettings,
  generateInterviewQuestion,
  requestAPI
} from '../services/interviewApi.js'

import {
  loadInterviewDraft,
  saveInterviewDraft,
  deleteInterviewDraft
} from '../services/interviewDraft.js'

// ==========================================
// 면접 설정
// ==========================================

const props = defineProps({
  resumeContext: { type: Object, default: null }
})

const company = ref(props.resumeContext?.company || '')
const position = ref(props.resumeContext?.position || '')

const hasResumeContext = computed(() =>
  Boolean(props.resumeContext?.entries?.some(item =>
    typeof item?.answer === 'string' && item.answer.trim()
  ))
)

const activeResumeContext = ref(null)
const RESUME_INTERVIEW_STORAGE_KEY = 'ai_career_coach_interview_resume_context_v1'

// 기존 면접의 자동 저장과 별도로 자소서 참고 자료도 복원합니다.
function rememberInterviewResume(context, settings, firstQuestion) {
  try {
    if (!context) {
      localStorage.removeItem(RESUME_INTERVIEW_STORAGE_KEY)
      return
    }
    localStorage.setItem(RESUME_INTERVIEW_STORAGE_KEY, JSON.stringify({
      version: 1,
      company: settings.company,
      position: settings.position,
      personality: settings.personality,
      firstQuestion,
      context
    }))
  } catch (error) {
    console.warn('자기소개서 기반 면접 정보 저장 실패:', error)
  }
}

function restoreInterviewResume(settings, room) {
  try {
    const raw = localStorage.getItem(RESUME_INTERVIEW_STORAGE_KEY)
    if (!raw) return null
    const saved = JSON.parse(raw)
    const originalQuestion = room.history?.[0]?.question || room.question
    if (saved.version !== 1 || saved.company !== settings.company ||
        saved.position !== settings.position || saved.personality !== settings.personality ||
        saved.firstQuestion !== originalQuestion) return null
    return saved.context || null
  } catch {
    return null
  }
}

function resumeContextFor(settings) {
  if (!hasResumeContext.value) return null
  if (settings.company.trim() !== props.resumeContext.company.trim() ||
      settings.position.trim() !== props.resumeContext.position.trim()) return null

  // 선택한 문항을 우선 배치하고, 다른 문항도 참고 자료로 전달
  const source = props.resumeContext
  const sorted = [...source.entries].sort((a, b) =>
    Number(b.id === source.selectedEntryId) - Number(a.id === source.selectedEntryId)
  )
  const entries = sorted
    .filter(item => typeof item.question === 'string' && typeof item.answer === 'string' && item.answer.trim())
    .slice(0, 5)
    .map(item => ({
      question: item.question.trim().slice(0, 500),
      answer: item.answer.trim().slice(0, 1600)
    }))

  return entries.length ? {
    company: settings.company.trim(),
    position: settings.position.trim(),
    entries
  } : null
}
const personality = ref('차분한 분석형')

// 화면 상태
const screen = ref('setup')
const loading = ref(false)
const errorMessage = ref('')

// AI 질문 정보
const question = ref('')
const initialStage = ref('아이스브레이킹')
const initialQuestionNumber = ref(1)
const totalQuestions = ref(13)

// 저장된 면접
const savedDraft = ref(null)

// ==========================================
// 1. 저장된 면접 확인
// ==========================================

onMounted(() => {
  savedDraft.value = loadInterviewDraft()

  if (savedDraft.value) {
    console.log('저장된 면접을 발견했습니다')
  }
})

// ==========================================
// 2. 새로운 면접 시작
// ==========================================

async function startInterview(settings) {
  if (loading.value) return

  loading.value = true
  errorMessage.value = ''

  company.value = settings.company
  position.value = settings.position
  personality.value = settings.personality
  activeResumeContext.value = resumeContextFor(settings)

  try {
    // 기존 면접 설정 전달
    await saveInterviewSettings(settings)

    // 첫 번째 AI 질문 생성
    const result = activeResumeContext.value
      ? await requestAPI('/api/interview/question', {
          ...settings,
          resumeContext: activeResumeContext.value
        })
      : await generateInterviewQuestion(settings)

    if (!result.question) {
      throw new Error('AI 질문을 만들지 못했어요. 다시 시도해 주세요.')
    }

    question.value = result.question
    initialStage.value =
      result.stage || '아이스브레이킹'

    initialQuestionNumber.value =
      result.questionNumber || 1

    totalQuestions.value =
      result.totalQuestions || 13

    // 첫 질문 생성 후 임시 저장
    const draft = saveInterviewDraft(
      {
        company: company.value,
        position: position.value,
        personality: personality.value
      },
      {
        question: question.value,
        stage: initialStage.value,
        questionNumber: initialQuestionNumber.value,
        totalQuestions: totalQuestions.value,
        history: [],
        answer: '',
        completed: false,
        closingMessage: ''
      }
    )

    savedDraft.value = draft
    rememberInterviewResume(activeResumeContext.value, settings, question.value)

    if (!draft) {
      console.warn(
        '브라우저 저장에 실패했지만 면접은 계속 진행합니다'
      )
    }

    // 면접실로 이동
    screen.value = 'interview'

  } catch (error) {
    console.error('면접 시작 오류:', error)

    errorMessage.value =
      error.message || '면접을 시작하지 못했어요. 다시 시도해 주세요.'

  } finally {
    loading.value = false
  }
}

// ==========================================
// 3. 저장된 면접 이어하기
// ==========================================

function resumeInterview() {
  const draft = loadInterviewDraft()

  if (!draft) {
    savedDraft.value = null
    errorMessage.value =
      '저장된 면접을 찾을 수 없어요.'
    return
  }

  const settings = draft.settings
  const room = draft.room

  // 면접 설정 복원
  company.value = settings.company
  position.value = settings.position
  personality.value = settings.personality

  // 저장된 첫 질문 복원
  question.value = room.question

  initialStage.value =
    room.stage || '아이스브레이킹'

  initialQuestionNumber.value =
    room.questionNumber || 1

  totalQuestions.value =
    room.totalQuestions || 13

  errorMessage.value = ''

  // API를 다시 호출하지 않고 면접실 복원
  activeResumeContext.value = restoreInterviewResume(settings, room)
  screen.value = 'interview'

  console.log('저장된 면접 불러오기 완료')
}

// ==========================================
// 4. 임시 저장 기록 삭제
// ==========================================

function clearSavedDraft() {
  if (loading.value) return

  const confirmed = window.confirm(
    '저장된 면접 기록을 삭제할까요?'
  )

  if (!confirmed) return

  const deleted = deleteInterviewDraft()

  if (deleted) {
    savedDraft.value = null
    rememberInterviewResume(null)
    errorMessage.value = ''
  } else {
    errorMessage.value =
      '저장 기록을 삭제하지 못했어요.'
  }
}

// ==========================================
// 5. 설정 화면으로 돌아가기
// ==========================================

function goBack() {
  if (loading.value) return

  screen.value = 'setup'
  question.value = ''
  errorMessage.value = ''

  initialStage.value = '아이스브레이킹'
  initialQuestionNumber.value = 1
  totalQuestions.value = 13
  activeResumeContext.value = null

  // 저장 기록은 삭제하지 않음
  savedDraft.value = loadInterviewDraft()
}
</script>

<template>
  <div class="app">

    <!-- AI 취업 코치 공통 헤더 -->
    <header class="header">
      <div
        class="logo career-brand"
        role="button"
        tabindex="0"
        aria-label="면접 설정 화면으로 이동"
        @click="goBack"
        @keydown.enter="goBack"
        @keydown.space.prevent="goBack"
      >
        <span class="brand-ai">AI</span>
        <span class="brand-career">CAREER</span>
        <span class="brand-coach">COACH</span>
      </div>
    </header>

    <!-- 면접 설정 화면 -->
    <template v-if="screen === 'setup'">
      <section v-if="hasResumeContext" class="resume-mode-notice">
        <h3>자기소개서를 참고하는 맞춤형 면접</h3>
        <p>기업·직무가 자동으로 입력됐어요. 기업이나 직무를 바꾸면 일반 면접으로 진행돼요.</p>
      </section>

      <!-- 저장된 면접 알림 -->
      <section
        v-if="savedDraft && !hasResumeContext"
        class="draft-banner"
      >
        <div class="draft-heading">
          <div>
            <h3>저장된 면접이 있어요</h3>
          </div>

          <span class="draft-icon">↗</span>
        </div>

        <p class="draft-description">
          이전에 진행하던 면접을 이어서 할 수 있어요.
        </p>

        <div class="draft-details">
          <div>
            <span>지원 기업</span>
            <strong>
              {{ savedDraft.settings.company }}
            </strong>
          </div>

          <div>
            <span>지원 직무</span>
            <strong>
              {{ savedDraft.settings.position }}
            </strong>
          </div>

          <div>
            <span>면접관 성격</span>
            <strong>
              {{ savedDraft.settings.personality }}
            </strong>
          </div>
        </div>

        <div class="draft-actions">
          <button
            type="button"
            class="delete-draft"
            @click="clearSavedDraft"
          >
            저장 기록 삭제
          </button>

          <button
            type="button"
            class="resume-draft"
            @click="resumeInterview"
          >
            <span>면접 이어하기</span>
            <span>↗</span>
          </button>
        </div>
      </section>

      <!-- 기존 면접 설정 컴포넌트 -->
      <InterviewSetup
        :loading="loading"
        :error-message="errorMessage"
        :initial-settings="{
          company,
          position,
          personality
        }"
        @start="startInterview"
        @clear-error="errorMessage = ''"
      />

    </template>

    <!-- AI 면접실 -->
    <InterviewRoom
      v-else
      :company="company"
      :position="position"
      :personality="personality"
      :question="question"
      :initial-stage="initialStage"
      :initial-question-number="initialQuestionNumber"
      :total-questions="totalQuestions"
      :resume-context="activeResumeContext"
      @back="goBack"
    />

    <!-- 공통 푸터: 서비스명 통일 -->
    <footer class="footer">
      <span>AI CAREER COACH</span>
      <span>취업 준비를 위한 AI 연습 서비스</span>
    </footer>

  </div>
</template>

<style src="../styles/interview.css"></style>

<style scoped>
.resume-mode-notice {
  width: calc(100% - 40px);
  max-width: 920px;
  box-sizing: border-box;
  margin: 30px auto 0;
  padding: 24px 30px;
  background: #f0f5fd;
  border: 1px solid #cfdff7;
  border-radius: 8px;
}
.resume-mode-notice h3 { margin: 0 0 8px; color: #183e74; font-size: var(--fs-xl); }
.resume-mode-notice p { margin: 0; color: #526987; font-size: var(--fs-sm); line-height: 1.8; }
/* 홈 화면과 동일한 AI CAREER COACH 브랜드 */
.header .career-brand {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin: 0;
  padding: 0;
  font-size: var(--fs-2xl);
  font-weight: var(--fw-extrabold);
  letter-spacing: -0.7px;
  line-height: 1.2;
  white-space: nowrap;
  cursor: pointer;
}

.header .career-brand .brand-ai,
.header .career-brand .brand-coach {
  color: #111111;
}

.header .career-brand .brand-career {
  color: #2b66c3;
}

.header .career-brand:focus-visible {
  outline: 2px solid #2b66c3;
  outline-offset: 6px;
  border-radius: 2px;
}

.header .career-tagline {
  display: flex;
  align-items: center;
  color: #999999;
  font-size: var(--fs-2xs);
  font-weight: var(--fw-bold);
  letter-spacing: 1.5px;
  white-space: nowrap;
}

/* 저장된 면접 알림 */
.draft-banner {
  width: calc(100% - 40px);
  max-width: 920px;
  margin: 30px auto 0;
  padding: 28px 30px;
  background: #fff;
  border: 1px solid #dedede;
  border-radius: 8px;
}

.draft-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
}

.draft-eyebrow {
  display: block;
  margin-bottom: 9px;
  color: #888;
  font-size: var(--fs-2xs);
  font-weight: var(--fw-bold);
  letter-spacing: 2px;
}

.draft-heading h3 {
  margin: 0;
  color: #111;
  font-size: var(--fs-2xl);
  letter-spacing: -0.6px;
}

.draft-icon {
  font-size: var(--fs-3xl);
  color: #777;
}

.draft-description {
  margin: 15px 0 22px;
  color: #777;
  font-size: var(--fs-md);
  line-height: 1.8;
}

.draft-details {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 15px;
  padding: 20px;
  background: #f7f7f7;
  border-radius: 5px;
}

.draft-details div {
  display: flex;
  flex-direction: column;
  gap: 9px;
  min-width: 0;
}

.draft-details span {
  color: #888;
  font-size: var(--fs-2xs);
  font-weight: var(--fw-bold);
}

.draft-details strong {
  color: #222;
  font-size: var(--fs-md);
  overflow-wrap: anywhere;
}

.draft-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 22px;
}

.delete-draft,
.resume-draft {
  min-height: 44px;
  padding: 12px 17px;
  border-radius: 4px;
  font-size: var(--fs-sm);
  font-weight: var(--fw-bold);
  cursor: pointer;
}

.delete-draft {
  background: #fff;
  color: #555;
  border: 1px solid #ddd;
}

.delete-draft:hover {
  border-color: #111;
}

.resume-draft {
  display: flex;
  align-items: center;
  gap: 20px;
  background: #111;
  color: #fff;
  border: 1px solid #111;
}

.resume-draft:hover {
  background: #333;
}

@media (max-width: 650px) {
  .header .career-brand {
    font-size: var(--fs-xl);
    gap: 3px;
  }

  .header .career-tagline {
    font-size: var(--fs-2xs);
    letter-spacing: 0.8px;
    white-space: normal;
    text-align: right;
  }

  .draft-banner {
    padding: 22px;
  }

  .draft-details {
    grid-template-columns: 1fr;
  }

  .draft-actions {
    flex-direction: column;
  }

  .delete-draft,
  .resume-draft {
    width: 100%;
    justify-content: center;
  }
}
</style>
