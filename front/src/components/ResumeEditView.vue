<script setup>
import { appLocalStorage } from '../services/appStorage.js'
import { apiFetch } from '../services/apiFetch.js'
import { isDemoMode } from '../demo/demoMode.js'
import { computed, nextTick, onMounted, onBeforeUnmount, reactive, ref, watch } from 'vue'
import AppHeader from './common/AppHeader.vue'
import AppFooter from './common/AppFooter.vue'
import AppCard from './common/AppCard.vue'
import AppButton from './common/AppButton.vue'
import AppNotice from './common/AppNotice.vue'
import { clearRevisionBackups, removeRevisionBackup } from '../services/resumeRevisionBackup.js'
import { clearResumeEvaluations, removeResumeEvaluation } from '../services/resumeEvaluation.js'
import ResumePrivacyNotice from './resume/ResumePrivacyNotice.vue'
import { API_BASE_URL } from '../services/interviewApi.js'

// 데모 모드: 샘플 자기소개서로 진행하고 입력 칸은 읽기 전용으로 둡니다.
const demo = isDemoMode()

// 자기소개서 AI 첨삭 화면
// ResumeCoachView(자기소개서 분석)와 같은 구조이며, 같은 브라우저 초안을 함께 사용합니다.
// 분석은 개선 방향만 제시하고, 첨삭은 실제 수정본을 받아 결과 화면에서 비교합니다.
const emit = defineEmits(['back', 'edit-complete'])

const STORAGE_KEY = 'ai_career_coach_resume_draft_v1'
const MAX_QUESTIONS = 8
const MAX_EDIT_ANSWER = 5000
const MIN_CHAR_LIMIT = 100
const MAX_CHAR_LIMIT = 5000

const company = ref('')
const position = ref('')
const entries = ref([{ id: 1, question: '', answer: '' }])
const activeId = ref(1)
const nextId = ref(2)
const lastSavedAt = ref('')
const notice = ref('')
const noticeType = ref('success')
const savedSnapshot = ref('')

// AI 첨삭 API (주소는 services/interviewApi.js의 API_BASE_URL)
const EDIT_API_URL = `${API_BASE_URL}/api/resume/edit`
const analysisLoading = ref(false)
const analyzingEntryId = ref(null)
let analysisController = null

// ===== 화면 표시용 상태 (입력 칸별 오류, 진행 시간) =====
// 검증 규칙과 API 요청은 그대로이며, 결과를 어디에 보여 줄지만 정합니다.
const FIELD_IDS = {
  company: 're-company',
  position: 're-position',
  question: 're-question',
  answer: 're-answer',
  charLimit: 're-char-limit'
}
const fieldErrors = reactive({ company: '', position: '', question: '', answer: '', charLimit: '' })
const elapsedSeconds = ref(0)
let elapsedTimer = null

function startElapsed() {
  stopElapsed()
  elapsedSeconds.value = 0
  elapsedTimer = setInterval(() => { elapsedSeconds.value += 1 }, 1000)
}

function stopElapsed() {
  if (elapsedTimer) {
    clearInterval(elapsedTimer)
    elapsedTimer = null
  }
}

// AI 응답은 보통 30초~1분이 걸려 경과 시간에 따라 문구를 바꿉니다.
const progressMessage = computed(() => {
  const seconds = elapsedSeconds.value
  if (seconds < 10) return '문항을 읽고 있어요'
  if (seconds < 30) return '문장과 구성을 다듬고 있어요'
  if (seconds < 50) return '결과를 정리하고 있어요'
  return '거의 다 됐어요. 조금만 기다려 주세요'
})

function clearFieldErrors() {
  Object.keys(fieldErrors).forEach(key => { fieldErrors[key] = '' })
}

// 첫 번째 오류 칸으로 이동해 포커스를 옮깁니다.
function focusFirstError() {
  nextTick(() => {
    const key = Object.keys(FIELD_IDS).find(name => fieldErrors[name])
    const element = key && document.getElementById(FIELD_IDS[key])
    if (!element) return
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    element.scrollIntoView({ block: 'center', behavior: reducedMotion ? 'auto' : 'smooth' })
    element.focus({ preventScroll: true })
  })
}

// 사용자가 취소하면 입력 내용은 그대로 두고 잠금만 풉니다.
function cancelByUser() {
  if (!analysisLoading.value) return
  cancelAnalysis()
  setNotice('AI 첨삭을 취소했어요. 입력한 내용은 그대로 남아 있어요.')
}

// 기업 공고의 글자 수 제한 (선택, 저장하지 않음)
const charLimit = ref('')

// 현재 수정 내용과 서버에 보낸 내용이 일치하는지 검사합니다.
const currentSignature = computed(() => JSON.stringify({
  company: company.value.trim(),
  position: position.value.trim(),
  question: activeEntry.value?.question?.trim() || '',
  answer: activeEntry.value?.answer?.trim() || '',
  charLimit: parsedCharLimit.value
}))

// 빈 값이면 null, 올바르지 않으면 undefined
const parsedCharLimit = computed(() => {
  const value = String(charLimit.value ?? '').trim()
  if (!value) return null
  const number = Number(value)
  if (!Number.isInteger(number) || number < MIN_CHAR_LIMIT || number > MAX_CHAR_LIMIT) return undefined
  return number
})

const activeEntry = computed(() =>
  entries.value.find(item => item.id === activeId.value) || entries.value[0]
)

// 답변 길이 안내 (검증 규칙과 같은 기준)
const ANSWER_LIMIT = MAX_EDIT_ANSWER
const answerOverLimit = computed(() => (activeEntry.value?.answer.trim().length || 0) > MAX_EDIT_ANSWER)
const answerHint = computed(() => {
  const length = activeEntry.value?.answer.trim().length || 0
  if (length > MAX_EDIT_ANSWER) return `AI 첨삭은 ${MAX_EDIT_ANSWER.toLocaleString('ko-KR')}자까지 가능해요. ${(length - MAX_EDIT_ANSWER).toLocaleString('ko-KR')}자를 줄여 주세요.`
  if (length === 0) return '공백 포함 50자 이상 작성하면 첨삭할 수 있어요.'
  if (length < 50) return `${50 - length}자 더 작성하면 첨삭할 수 있어요.`
  return '첨삭할 수 있는 분량이에요.'
})

// 분석이 시작되면 취소 버튼으로, 끝나면 시작 버튼으로 포커스를 옮깁니다.
const cancelButton = ref(null)
const startButton = ref(null)
watch(analysisLoading, loading => {
  nextTick(() => {
    const target = loading ? cancelButton.value : startButton.value
    target?.$el?.focus?.()
  })
})

// 칸별 오류가 모두 해결되면 하단의 검증 요약 문구도 지웁니다. (다른 안내는 유지)
let validationSummary = ''
watch(() => Object.values(fieldErrors).some(Boolean), hasErrors => {
  if (!hasErrors && validationSummary && notice.value === validationSummary) notice.value = ''
  if (!hasErrors) validationSummary = ''
})

// 입력을 고치면 해당 칸의 오류 표시를 지웁니다.
watch(company, () => { fieldErrors.company = '' })
watch(position, () => { fieldErrors.position = '' })
watch(() => activeEntry.value?.question, () => { fieldErrors.question = '' })
watch(() => activeEntry.value?.answer, () => { fieldErrors.answer = '' })
watch(charLimit, () => { fieldErrors.charLimit = '' })

const totalCharacters = computed(() =>
  entries.value.reduce((sum, item) => sum + item.answer.length, 0)
)

const completedCount = computed(() =>
  entries.value.filter(item => item.question.trim() && item.answer.trim()).length
)

const draftData = computed(() => ({
  company: company.value,
  position: position.value,
  entries: entries.value.map(item => ({
    id: item.id,
    question: item.question,
    answer: item.answer
  }))
}))

const hasUnsavedChanges = computed(() =>
  JSON.stringify(draftData.value) !== savedSnapshot.value
)

const savedTimeLabel = computed(() => {
  if (!lastSavedAt.value) return '아직 저장하지 않음'
  const date = new Date(lastSavedAt.value)
  return Number.isNaN(date.getTime())
    ? '저장 기록 있음'
    : `최근 저장 ${date.toLocaleString('ko-KR')}`
})

function setNotice(message, type = 'success') {
  notice.value = message
  noticeType.value = type
}

function addEntry() {
  if (entries.value.length >= MAX_QUESTIONS) {
    setNotice(`문항은 최대 ${MAX_QUESTIONS}개까지 작성할 수 있어요.`, 'error')
    return
  }
  const id = nextId.value++
  entries.value.push({ id, question: '', answer: '' })
  activeId.value = id
  notice.value = ''
}

function removeEntry(id) {
  if (entries.value.length === 1) {
    setNotice('문항은 최소 한 개가 필요해요.', 'error')
    return
  }
  entries.value = entries.value.filter(item => item.id !== id)
  removeResumeEvaluation(id)
  if (activeId.value === id) {
    activeId.value = entries.value[0].id
  }
  notice.value = ''
}

function saveDraft() {
  try {
    const savedAt = new Date().toISOString()
    const payload = { version: 1, ...draftData.value, savedAt }
    appLocalStorage().setItem(STORAGE_KEY, JSON.stringify(payload))
    lastSavedAt.value = savedAt
    savedSnapshot.value = JSON.stringify(draftData.value)
    setNotice('자기소개서 초안을 이 브라우저에 저장했어요.')
    return true
  } catch (error) {
    console.error('자기소개서 저장 오류:', error)
    setNotice('저장에 실패했어요. 브라우저 저장공간 설정을 확인해 주세요.', 'error')
    return false
  }
}

function cancelAnalysis() {
  const controller = analysisController
  analysisController = null
  analysisLoading.value = false
  analyzingEntryId.value = null
  stopElapsed()
  controller?.abort()
}

function resetDraft() {
  if (!window.confirm('작성 중인 내용과 이 브라우저에 저장된 초안을 모두 삭제할까요?')) return
  cancelAnalysis()
  try {
    appLocalStorage().removeItem(STORAGE_KEY)
    clearRevisionBackups()
    clearResumeEvaluations()
  } catch (error) {
    console.error('자기소개서 삭제 오류:', error)
    setNotice('저장된 데이터를 삭제하지 못했어요.', 'error')
    return
  }
  company.value = ''
  position.value = ''
  entries.value = [{ id: 1, question: '', answer: '' }]
  activeId.value = 1
  nextId.value = 2
  lastSavedAt.value = ''
  savedSnapshot.value = JSON.stringify(draftData.value)
  setNotice('자기소개서 초안을 초기화했어요.')
}

function goHome() {
  if (hasUnsavedChanges.value && !window.confirm('저장하지 않은 수정 내용이 있어요. 홈으로 돌아갈까요?')) {
    return
  }
  emit('back')
}


// 현재 선택한 문항 한 개를 첨삭합니다. (다른 문항은 자동 전송하지 않음)
async function editCurrentEntry() {
  if (analysisLoading.value || !activeEntry.value) return

  const entry = activeEntry.value
  const payload = {
    company: company.value.trim(),
    position: position.value.trim(),
    question: entry.question.trim(),
    answer: entry.answer.trim(),
    charLimit: parsedCharLimit.value
  }

  // 모든 칸을 한 번에 확인해 칸별로 표시합니다. (규칙과 요약 문구는 기존과 같음)
  clearFieldErrors()
  if (!payload.company) fieldErrors.company = '지원 기업을 입력해 주세요.'
  if (!payload.position) fieldErrors.position = '지원 직무를 입력해 주세요.'
  if (!payload.question) fieldErrors.question = '자기소개서 질문을 입력해 주세요.'
  if (payload.answer.length < 50) {
    fieldErrors.answer = `답변을 50자 이상 입력해 주세요. (지금 ${payload.answer.length.toLocaleString('ko-KR')}자)`
  } else if (payload.answer.length > MAX_EDIT_ANSWER) {
    fieldErrors.answer = `AI 첨삭은 ${MAX_EDIT_ANSWER.toLocaleString('ko-KR')}자까지 가능해요. (지금 ${payload.answer.length.toLocaleString('ko-KR')}자)`
  }
  if (payload.charLimit === undefined) {
    fieldErrors.charLimit = `${MIN_CHAR_LIMIT}~${MAX_CHAR_LIMIT.toLocaleString('ko-KR')} 사이의 숫자로 입력하거나 비워 두세요.`
  }

  const summary = !payload.company || !payload.position
    ? 'AI 첨삭을 시작하려면 지원 기업과 직무를 입력해 주세요.'
    : !payload.question
      ? '먼저 자기소개서 질문을 입력해 주세요.'
      : payload.answer.length < 50
        ? 'AI 첨삭을 위해 답변을 50자 이상 입력해 주세요.'
        : payload.answer.length > MAX_EDIT_ANSWER
          ? `AI 첨삭은 답변 ${MAX_EDIT_ANSWER.toLocaleString('ko-KR')}자까지 가능해요.`
          : payload.charLimit === undefined
            ? `글자 수 제한은 ${MIN_CHAR_LIMIT}~${MAX_CHAR_LIMIT}자 사이의 숫자로 입력하거나 비워 두세요.`
            : ''
  if (summary) {
    setNotice(summary, 'error')
    validationSummary = summary
    focusFirstError()
    return
  }

  const requestedId = entry.id
  // 이 문항으로 새 분석·첨삭을 시작하면 이전 결과의 되돌리기 보관본은 정리합니다.
  removeRevisionBackup(requestedId)
  const requestedSignature = JSON.stringify(payload)
  const controller = new AbortController()
  analysisController = controller
  analysisLoading.value = true
  analyzingEntryId.value = requestedId
  startElapsed()
  setNotice(demo ? '샘플 첨삭 결과를 불러오고 있어요. 데모에서는 AI를 호출하지 않아요.' : 'AI가 자기소개서를 첨삭하고 있어요. 끝나면 결과 화면으로 이동해요.')

  // 백엔드에서는 최대 60초까지 응답을 기다립니다.
  const timer = setTimeout(() => controller.abort(), 70000)

  try {
    const response = await apiFetch(EDIT_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal
    })

    let data = {}
    try {
      data = await response.json()
    } catch {
      throw new Error('서버 응답을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.')
    }

    if (!response.ok || data.success !== true || !data.edit) {
      throw new Error(data.error || 'AI 첨삭에 실패했어요. 잠시 후 다시 시도해 주세요.')
    }

    // 첨삭 진행 중 다른 문항으로 이동하거나 내용을 수정했다면
    // 이전 답변에 대한 첨삭 결과로 화면을 이동시키지 않습니다.
    if (requestedId !== activeId.value || requestedSignature !== currentSignature.value) {
      setNotice('첨삭 중 작성 내용이 변경됐어요. 현재 선택한 문항으로 다시 첨삭해 주세요.', 'error')
      return
    }

    // 첨삭 후 편집 화면으로 돌아와도 입력 내용이 유지되도록 저장합니다.
    if (!saveDraft()) {
      setNotice('작성 내용을 저장하지 못해 결과 화면으로 이동하지 않았어요. 브라우저 저장 설정을 확인해 주세요.', 'error')
      return
    }

    // 부모(App.vue)가 별도 결과 페이지를 렌더링합니다.
    emit('edit-complete', {
      company: company.value.trim(),
      position: position.value.trim(),
      selectedEntryId: requestedId,
      entries: draftData.value.entries.map(item => ({ ...item })),
      edit: data.edit
    })
  } catch (error) {
    if (analysisController !== controller) return // 사용자가 초기화하거나 화면을 닫아 취소함
    console.error('자기소개서 첨삭 요청 실패:', error)
    const message = error?.name === 'AbortError'
      ? 'AI 첨삭 응답 시간이 초과되었어요. 다시 시도해 주세요.'
      : error instanceof TypeError
        ? '서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.'
        : error?.message || 'AI 첨삭 중 오류가 발생했어요.'
    setNotice(message, 'error')
  } finally {
    clearTimeout(timer)
    // 성공·실패·시간 초과 어느 경우든 여기서 잠금이 풀립니다.
    if (analysisController === controller) {
      analysisController = null
      analysisLoading.value = false
      analyzingEntryId.value = null
      stopElapsed()
    }
  }
}

onBeforeUnmount(() => {
  cancelAnalysis()
})

onMounted(() => {
  try {
    const raw = appLocalStorage().getItem(STORAGE_KEY)
    if (raw) {
      const saved = JSON.parse(raw)
      if (saved?.version === 1 && Array.isArray(saved.entries)) {
        const validEntries = saved.entries
          .slice(0, MAX_QUESTIONS)
          .filter(item => item && typeof item.question === 'string' && typeof item.answer === 'string')
          .map((item, index) => ({
            id: index + 1,
            question: item.question,
            answer: item.answer
          }))
        company.value = typeof saved.company === 'string' ? saved.company : ''
        position.value = typeof saved.position === 'string' ? saved.position : ''
        entries.value = validEntries.length ? validEntries : [{ id: 1, question: '', answer: '' }]
        nextId.value = entries.value.length + 1
        activeId.value = entries.value[0].id
        lastSavedAt.value = typeof saved.savedAt === 'string' ? saved.savedAt : ''
        setNotice(demo ? '샘플 자기소개서를 불러왔어요. 데모에서는 내용을 바꿀 수 없어요.' : '이 브라우저에 저장된 자기소개서 초안을 불러왔어요.')
      }
    }
  } catch (error) {
    console.error('자기소개서 불러오기 오류:', error)
    setNotice('기존 저장 내용을 불러오지 못했어요. 새 초안을 작성할 수 있어요.', 'error')
  }
  savedSnapshot.value = JSON.stringify(draftData.value)
})
</script>

<template>
  <div class="resume-page">
    <AppHeader show-home @home="goHome" />

    <main class="main-content">
      <div class="page-heading">
        <div>
          <h1>자기소개서 AI 첨삭</h1>
          <p>선택한 문항의 사실은 그대로 두고 문장과 구성만 다듬어 드려요.</p>
        </div>
        <p :class="['draft-status', { unsaved: hasUnsavedChanges }]" aria-live="polite">
          <span class="status-dot" aria-hidden="true"></span>
          {{ hasUnsavedChanges ? '저장하지 않은 변경 사항' : savedTimeLabel }}
        </p>
      </div>

      <AppCard class="target-card" aria-labelledby="re-target-heading">
        <h2 id="re-target-heading" class="section-title">지원 정보</h2>
        <div class="target-inputs">
          <div class="field">
            <label :for="FIELD_IDS.company" class="field-label">지원 기업 <span class="field-badge">필수</span></label>
            <input
              :id="FIELD_IDS.company"
              v-model="company"
              type="text"
              maxlength="100"
              placeholder="예: 삼성전자"
              autocomplete="organization"
              aria-required="true"
              :readonly="analysisLoading || demo"
              :aria-invalid="fieldErrors.company ? 'true' : undefined"
              :aria-describedby="fieldErrors.company ? `${FIELD_IDS.company}-error` : undefined"
            />
            <p v-if="fieldErrors.company" :id="`${FIELD_IDS.company}-error`" class="field-help error">{{ fieldErrors.company }}</p>
          </div>
          <div class="field">
            <label :for="FIELD_IDS.position" class="field-label">지원 직무 <span class="field-badge">필수</span></label>
            <input
              :id="FIELD_IDS.position"
              v-model="position"
              type="text"
              maxlength="100"
              placeholder="예: 반도체 공정기술"
              aria-required="true"
              :readonly="analysisLoading || demo"
              :aria-invalid="fieldErrors.position ? 'true' : undefined"
              :aria-describedby="fieldErrors.position ? `${FIELD_IDS.position}-error` : undefined"
            />
            <p v-if="fieldErrors.position" :id="`${FIELD_IDS.position}-error`" class="field-help error">{{ fieldErrors.position }}</p>
          </div>
        </div>
      </AppCard>

      <section class="editor-layout" aria-label="자기소개서 문항 작성">
        <AppCard as="aside" padding="none" class="question-sidebar" aria-labelledby="re-questions-heading">
          <div class="sidebar-head">
            <h2 id="re-questions-heading" class="section-title">자기소개서 문항</h2>
            <p>{{ completedCount }} / {{ entries.length }}개 문항 작성</p>
          </div>
          <div class="question-buttons">
            <button
              v-for="(item, index) in entries"
              :key="item.id"
              type="button"
              :class="['question-tab', { active: item.id === activeId }]"
              :aria-pressed="item.id === activeId"
              :disabled="analysisLoading"
              @click="activeId = item.id"
            >
              <span class="tab-title">문항 {{ String(index + 1).padStart(2, '0') }}</span>
              <small :class="{ empty: !item.question.trim() }">{{ item.question.trim() ? item.question : '질문을 입력하면 여기에 표시돼요' }}</small>
              <template v-if="item.question.trim() && item.answer.trim()">
                <span class="complete-dot" aria-hidden="true"></span>
                <span class="visually-hidden">작성 완료</span>
              </template>
            </button>
          </div>
          <button type="button" class="add-question" :disabled="entries.length >= MAX_QUESTIONS || analysisLoading || demo" @click="addEntry">
            + 문항 추가 ({{ entries.length }}/{{ MAX_QUESTIONS }})
          </button>
        </AppCard>

        <AppCard v-if="activeEntry" as="div" class="writing-card">
          <div class="editor-heading">
            <h2 class="section-title editor-title">문항 {{ String(entries.findIndex(item => item.id === activeId) + 1).padStart(2, '0') }}</h2>
            <AppButton v-if="entries.length > 1" variant="danger" size="sm" :disabled="analysisLoading || demo" @click="removeEntry(activeId)">문항 삭제</AppButton>
          </div>

          <div class="field">
            <label :for="FIELD_IDS.question" class="field-label">자기소개서 질문 <span class="field-badge">필수</span></label>
            <textarea
              :id="FIELD_IDS.question"
              v-model="activeEntry.question"
              class="question-input"
              rows="3"
              maxlength="1500"
              placeholder="기업에서 제시한 자기소개서 문항을 입력해 주세요"
              aria-required="true"
              :readonly="analysisLoading || demo"
              :aria-invalid="fieldErrors.question ? 'true' : undefined"
              :aria-describedby="[fieldErrors.question ? `${FIELD_IDS.question}-error` : '', `${FIELD_IDS.question}-count`].filter(Boolean).join(' ')"
            />
            <div class="field-meta">
              <p v-if="fieldErrors.question" :id="`${FIELD_IDS.question}-error`" class="field-help error">{{ fieldErrors.question }}</p>
              <span v-else></span>
              <span :id="`${FIELD_IDS.question}-count`" class="field-count">{{ activeEntry.question.length.toLocaleString('ko-KR') }} / 1,500자</span>
            </div>
          </div>

          <div class="field">
            <label :for="FIELD_IDS.answer" class="field-label">나의 답변 <span class="field-badge">필수</span></label>
            <textarea
              :id="FIELD_IDS.answer"
              v-model="activeEntry.answer"
              class="answer-input"
              rows="12"
              maxlength="10000"
              placeholder="경험을 바탕으로 작성해 주세요. 처음부터 완성된 문장이 아니어도 괜찮아요."
              aria-required="true"
              :readonly="analysisLoading || demo"
              :aria-invalid="fieldErrors.answer ? 'true' : undefined"
              :aria-describedby="`${FIELD_IDS.answer}-help ${FIELD_IDS.answer}-count re-privacy-line`"
            />
            <div class="field-meta">
              <p :id="`${FIELD_IDS.answer}-help`" :class="['field-help', { error: fieldErrors.answer || answerOverLimit }]">
                {{ fieldErrors.answer || answerHint }}
              </p>
              <span :id="`${FIELD_IDS.answer}-count`" :class="['field-count', { over: answerOverLimit }]">
                {{ activeEntry.answer.length.toLocaleString('ko-KR') }} / {{ ANSWER_LIMIT.toLocaleString('ko-KR') }}자
              </span>
            </div>
            <ResumePrivacyNotice id="re-privacy" purpose="첨삭" :texts="[company, position, activeEntry.question, activeEntry.answer]" />
          </div>

          <div class="field limit-field">
            <label :for="FIELD_IDS.charLimit" class="field-label">글자 수 제한 <span class="field-badge optional">선택</span></label>
            <input
              :id="FIELD_IDS.charLimit"
              v-model="charLimit"
              type="number"
              inputmode="numeric"
              :min="MIN_CHAR_LIMIT"
              :max="MAX_CHAR_LIMIT"
              step="10"
              placeholder="예: 700"
              :readonly="analysisLoading || demo"
              :aria-invalid="fieldErrors.charLimit ? 'true' : undefined"
              :aria-describedby="`${FIELD_IDS.charLimit}-help`"
            />
            <p :id="`${FIELD_IDS.charLimit}-help`" :class="['field-help', { error: fieldErrors.charLimit }]">
              {{ fieldErrors.charLimit || '기업 공고의 글자 수 제한을 넣으면 그 안으로 맞춰요. 비워 두면 원본과 비슷한 분량으로 첨삭해요.' }}
            </p>
          </div>
        </AppCard>
      </section>

      <AppCard :class="['bottom-panel', { 'is-loading': analysisLoading }]">
        <template v-if="analysisLoading">
          <div class="progress">
            <span class="progress-spinner" aria-hidden="true"></span>
            <div class="progress-text">
              <strong role="status" aria-live="polite">{{ demo ? '샘플 결과를 불러오고 있어요' : progressMessage }}</strong>
              <p v-if="demo">데모에서는 AI를 호출하지 않고 준비된 샘플을 보여 드려요.</p>
              <p v-else>{{ elapsedSeconds }}초 지났어요 · 보통 30초~1분 정도 걸려요</p>
              <p class="lock-note">첨삭 중에는 수정할 수 없어요. 수정하려면 취소해 주세요.</p>
            </div>
          </div>
          <div class="actions">
            <AppButton ref="cancelButton" variant="secondary" size="lg" class="cancel-button" @click="cancelByUser">AI 첨삭 취소</AppButton>
          </div>
        </template>
        <template v-else>
          <div class="save-info">
            <strong>{{ entries.length }}개 문항 · 총 {{ totalCharacters.toLocaleString('ko-KR') }}자</strong>
            <p v-if="demo">데모 모드에서는 샘플 자기소개서로 진행하며, 입력 내용은 이 브라우저 밖으로 전송되지 않아요.</p>
            <p v-else>초안은 이 브라우저에만 저장되고 자기소개서 분석 화면과 함께 쓰여요. AI 첨삭을 시작하면 선택한 문항의 기업·직무·질문·답변이 서비스 서버를 거쳐 OpenAI로 전송돼요. 공용 컴퓨터에서는 개인정보에 주의해 주세요.</p>
            <AppNotice v-if="notice" class="notice" :tone="noticeType === 'error' ? 'error' : 'success'">{{ notice }}</AppNotice>
          </div>
          <div class="actions">
            <AppButton ref="startButton" size="lg" @click="editCurrentEntry">
              AI 첨삭 시작
              <template #trailing>↗</template>
            </AppButton>
            <AppButton variant="secondary" size="lg" :disabled="demo" @click="saveDraft">초안 저장</AppButton>
            <AppButton variant="danger" size="lg" :disabled="demo" @click="resetDraft">초안 전체 삭제</AppButton>
          </div>
        </template>
      </AppCard>
    </main>
    <AppFooter />
  </div>
</template>

<style scoped src="../styles/resume-editor.css"></style>
