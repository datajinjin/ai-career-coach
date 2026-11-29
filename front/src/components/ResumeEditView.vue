<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'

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

// 로컬 개발 서버의 AI 첨삭 API (백엔드 3000번 포트)
const EDIT_API_URL = 'http://localhost:3000/api/resume/edit'
const analysisLoading = ref(false)
const analyzingEntryId = ref(null)
let analysisController = null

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
  if (activeId.value === id) {
    activeId.value = entries.value[0].id
  }
  notice.value = ''
}

function saveDraft() {
  try {
    const savedAt = new Date().toISOString()
    const payload = { version: 1, ...draftData.value, savedAt }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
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
  controller?.abort()
}

function resetDraft() {
  if (!window.confirm('작성 중인 내용과 이 브라우저에 저장된 초안을 모두 삭제할까요?')) return
  cancelAnalysis()
  try {
    localStorage.removeItem(STORAGE_KEY)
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

  if (!payload.company || !payload.position) {
    setNotice('AI 첨삭을 시작하려면 지원 기업과 직무를 입력해 주세요.', 'error')
    return
  }
  if (!payload.question) {
    setNotice('먼저 자기소개서 질문을 입력해 주세요.', 'error')
    return
  }
  if (payload.answer.length < 50) {
    setNotice('AI 첨삭을 위해 답변을 50자 이상 입력해 주세요.', 'error')
    return
  }
  if (payload.answer.length > MAX_EDIT_ANSWER) {
    setNotice(`AI 첨삭은 답변 ${MAX_EDIT_ANSWER.toLocaleString('ko-KR')}자까지 가능해요.`, 'error')
    return
  }
  if (payload.charLimit === undefined) {
    setNotice(`글자 수 제한은 ${MIN_CHAR_LIMIT}~${MAX_CHAR_LIMIT}자 사이의 숫자로 입력하거나 비워 두세요.`, 'error')
    return
  }

  const requestedId = entry.id
  const requestedSignature = JSON.stringify(payload)
  const controller = new AbortController()
  analysisController = controller
  analysisLoading.value = true
  analyzingEntryId.value = requestedId
  setNotice('AI가 자기소개서를 첨삭하고 있어요. 첨삭 결과 화면으로 자동 이동합니다.')

  // 백엔드에서는 최대 60초까지 응답을 기다립니다.
  const timer = setTimeout(() => controller.abort(), 70000)

  try {
    const response = await fetch(EDIT_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal
    })

    let data = {}
    try {
      data = await response.json()
    } catch {
      throw new Error('서버에서 올바른 JSON 응답을 받지 못했습니다.')
    }

    if (!response.ok || data.success !== true || !data.edit) {
      throw new Error(data.error || `AI 첨삭 요청에 실패했습니다. (HTTP ${response.status})`)
    }

    // 첨삭 진행 중 다른 문항으로 이동하거나 내용을 수정했다면
    // 이전 답변에 대한 첨삭 결과로 화면을 이동시키지 않습니다.
    if (requestedId !== activeId.value || requestedSignature !== currentSignature.value) {
      setNotice('첨삭 중 작성 내용이 변경됐어요. 현재 선택한 문항으로 다시 첨삭해 주세요.', 'error')
      return
    }

    // 첨삭 후 편집 화면으로 돌아와도 입력 내용이 유지되도록 저장합니다.
    if (!saveDraft()) {
      setNotice('작성 내용을 보존할 수 없어 결과 화면으로 이동하지 않았습니다. 브라우저 저장 설정을 확인해 주세요.', 'error')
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
        ? '서버에 연결할 수 없어요. 백엔드 실행 상태와 CORS 설정을 확인해 주세요.'
        : error?.message || 'AI 첨삭 중 오류가 발생했어요.'
    setNotice(message, 'error')
  } finally {
    clearTimeout(timer)
    if (analysisController === controller) {
      analysisController = null
      analysisLoading.value = false
      analyzingEntryId.value = null
    }
  }
}

onBeforeUnmount(() => {
  cancelAnalysis()
})

onMounted(() => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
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
        setNotice('이 브라우저에 저장된 자기소개서 초안을 불러왔어요.')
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
    <header class="topbar">
      <strong class="brand" aria-label="AI Career Coach">
        <span>AI</span><span class="brand-accent">CAREER</span><span>COACH</span>
      </strong>
      <button type="button" class="home-link" @click="goHome">← 홈으로 돌아가기</button>
    </header>

    <main class="main-content">
      <div class="page-heading">
        <div>
          <span class="eyebrow">RESUME EDITING · STEP 01</span>
          <h1>자기소개서 AI 첨삭</h1>
          <p>첨삭할 문항을 선택하면 AI가 사실관계는 그대로 두고 문장과 구성을 다듬은 수정본을 제안합니다.</p>
        </div>
        <div class="draft-status" aria-live="polite">
          <span :class="['status-dot', { unsaved: hasUnsavedChanges }]"></span>
          {{ hasUnsavedChanges ? '저장하지 않은 변경 사항' : savedTimeLabel }}
        </div>
      </div>

      <section class="target-card" aria-labelledby="target-heading">
        <div class="section-heading">
          <span class="eyebrow">TARGET POSITION</span>
          <h2 id="target-heading">지원 정보</h2>
        </div>
        <div class="target-inputs">
          <label class="field">
            <span>지원 기업</span>
            <input v-model="company" type="text" maxlength="100" placeholder="예: 삼성전자" autocomplete="organization" />
          </label>
          <label class="field">
            <span>지원 직무</span>
            <input v-model="position" type="text" maxlength="100" placeholder="예: 반도체 공정기술" />
          </label>
        </div>
      </section>

      <section class="editor-layout" aria-label="자기소개서 문항 작성">
        <aside class="question-sidebar">
          <div class="sidebar-head">
            <span class="eyebrow">APPLICATION QUESTIONS</span>
            <h2>자기소개서 문항</h2>
            <p>{{ completedCount }} / {{ entries.length }}개 문항 작성</p>
          </div>
          <div class="question-buttons">
            <button
              v-for="(item, index) in entries"
              :key="item.id"
              type="button"
              :class="['question-tab', { active: item.id === activeId }]"
              :aria-pressed="item.id === activeId"
              @click="activeId = item.id"
            >
              <span>문항 {{ String(index + 1).padStart(2, '0') }}</span>
              <small>{{ item.question.trim() ? item.question : '문항 내용을 입력해 주세요' }}</small>
              <span v-if="item.question.trim() && item.answer.trim()" class="complete-dot" aria-label="작성됨"></span>
            </button>
          </div>
          <button type="button" class="add-question" :disabled="entries.length >= MAX_QUESTIONS" @click="addEntry">
            + 문항 추가 ({{ entries.length }}/{{ MAX_QUESTIONS }})
          </button>
        </aside>

        <div class="writing-card" v-if="activeEntry">
          <div class="editor-heading">
            <div>
              <span class="eyebrow">WRITE YOUR STORY</span>
              <h2>문항 {{ String(entries.findIndex(item => item.id === activeId) + 1).padStart(2, '0') }}</h2>
            </div>
            <button v-if="entries.length > 1" type="button" class="delete-question" @click="removeEntry(activeId)">문항 삭제</button>
          </div>

          <label class="field">
            <span>자기소개서 질문</span>
            <textarea v-model="activeEntry.question" class="question-input" rows="3" maxlength="1500"
              placeholder="기업에서 제시한 자기소개서 문항을 입력해 주세요" />
          </label>

          <label class="field answer-field">
            <span>나의 답변</span>
            <textarea v-model="activeEntry.answer" class="answer-input" rows="12" maxlength="10000"
              placeholder="경험을 바탕으로 작성해 주세요. 처음부터 완성된 문장이 아니어도 괜찮아요." />
          </label>
          <div class="word-count">
            <span>글자 수는 공백 포함 기준입니다. AI 첨삭은 {{ MAX_EDIT_ANSWER.toLocaleString('ko-KR') }}자까지 가능합니다.</span>
            <strong :class="{ over: activeEntry.answer.length > MAX_EDIT_ANSWER }">{{ activeEntry.answer.length.toLocaleString('ko-KR') }}자</strong>
          </div>

          <label class="field limit-field">
            <span>글자 수 제한 (선택)</span>
            <input v-model="charLimit" type="number" inputmode="numeric" :min="MIN_CHAR_LIMIT" :max="MAX_CHAR_LIMIT" step="10"
              placeholder="예: 700 — 비워 두면 원본과 비슷한 분량으로 첨삭" />
          </label>
        </div>
      </section>

      <section class="bottom-panel">
        <div class="save-info">
          <span class="eyebrow">DRAFT STATUS</span>
          <strong>{{ entries.length }}개 문항 · 총 {{ totalCharacters.toLocaleString('ko-KR') }}자</strong>
          <p>초안은 자기소개서 분석 화면과 함께 이 브라우저에만 저장됩니다. AI 첨삭 시작을 누르면 현재 선택한 문항의 기업·직무·질문·답변이 백엔드를 거쳐 OpenAI API로 전송되고, 완료 후 첨삭 결과 페이지로 이동합니다. 공용 컴퓨터에서는 개인정보에 주의해 주세요.</p>
          <p v-if="notice" :class="['notice', noticeType]" role="status">{{ notice }}</p>
        </div>
        <div class="actions">
          <button type="button" class="reset-button" @click="resetDraft">초안 전체 삭제</button>
          <button type="button" class="save-button" @click="saveDraft">초안 저장</button>
          <button type="button" class="analysis-button" :disabled="analysisLoading" @click="editCurrentEntry">{{ analysisLoading ? 'AI 첨삭 중...' : 'AI 첨삭 시작 ↗' }}</button>
        </div>
      </section>

    </main>
  </div>
</template>

<style scoped>
.resume-page { min-height: 100vh; min-height: 100dvh; background: #f7f7f7; color: #111; font-family: inherit; }
.topbar { min-height: 76px; padding: 0 clamp(22px, 5vw, 80px); background: #fff; border-bottom: 1px solid #e8e8e8; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.brand { display: flex; align-items: center; gap: 7px; font-size: 19px; font-weight: 800; letter-spacing: -.45px; white-space: nowrap; }
.brand-accent { color: #2b66c3; }
.home-link { background: transparent; border: 1px solid #dedede; border-radius: 6px; padding: 11px 17px; font: inherit; font-size: 12px; font-weight: 650; cursor: pointer; }
.home-link:hover { border-color: #111; }
.main-content { width: min(1240px, calc(100% - 44px)); margin: 0 auto; padding: 43px 0 65px; }
.page-heading { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; margin-bottom: 27px; }
.eyebrow { color: #888; font-size: 10px; letter-spacing: 1.5px; font-weight: 750; }
.page-heading h1 { margin: 12px 0 10px; font-size: clamp(28px, 3.8vw, 39px); letter-spacing: -1.3px; }
.page-heading p { margin: 0; color: #888; font-size: 13px; line-height: 1.8; }
.draft-status { display: flex; align-items: center; gap: 7px; color: #888; font-size: 11px; white-space: nowrap; }
.status-dot { width: 7px; height: 7px; border-radius: 50%; background: #858585; }
.status-dot.unsaved { background: #d79a28; }
.target-card, .question-sidebar, .writing-card, .bottom-panel { background: #fff; border: 1px solid #e4e4e4; border-radius: 9px; }
.target-card { padding: 26px 30px; margin-bottom: 20px; }
.section-heading h2 { margin: 8px 0 21px; font-size: 20px; letter-spacing: -.6px; }
.target-inputs { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 18px; }
.field { display: flex; flex-direction: column; gap: 10px; color: #333; font-weight: 650; font-size: 12px; }
.field input, .field textarea { width: 100%; box-sizing: border-box; padding: 14px 16px; border: 1px solid #dedede; border-radius: 6px; background: #fbfbfb; outline: none; font: inherit; font-weight: 400; font-size: 13px; line-height: 1.8; color: #111; resize: vertical; }
.field input:focus, .field textarea:focus { border-color: #222; background: #fff; }
.field input::placeholder, .field textarea::placeholder { color: #aaa; }
.editor-layout { display: grid; grid-template-columns: 280px minmax(0,1fr); gap: 20px; align-items: start; }
.question-sidebar { padding: 24px 17px; }
.sidebar-head { padding: 0 7px 17px; }
.sidebar-head h2 { margin: 10px 0 5px; font-size: 18px; }
.sidebar-head p { margin: 0; color: #999; font-size: 11px; }
.question-buttons { display: flex; flex-direction: column; gap: 8px; }
.question-tab { position: relative; display: flex; flex-direction: column; gap: 8px; width: 100%; text-align: left; padding: 15px; border: 1px solid #eee; border-radius: 6px; background: #fafafa; font: inherit; cursor: pointer; }
.question-tab.active { border-color: #222; background: #f0f0f0; }
.question-tab > span:first-child { font-size: 12px; font-weight: 700; }
.question-tab small { font-size: 11px; font-weight: 400; color: #888; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; max-width: 100%; }
.complete-dot { position: absolute; right: 13px; top: 15px; height: 7px; width: 7px; background: #2b66c3; border-radius: 50%; }
.add-question { width: 100%; margin-top: 16px; padding: 13px 10px; border: 1px dashed #bbb; background: #fff; border-radius: 6px; font: inherit; font-weight: 650; font-size: 12px; cursor: pointer; }
.add-question:disabled { opacity: .5; cursor: not-allowed; }
.writing-card { min-width: 0; padding: 29px 31px; }
.editor-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 24px; }
.editor-heading h2 { margin: 10px 0 0; font-size: 23px; }
.delete-question { padding: 8px 12px; background: #fff; border: 1px solid #dedede; border-radius: 5px; color: #888; font-size: 11px; cursor: pointer; }
.delete-question:hover { color: #b42318; border-color: #b42318; }
.question-input { min-height: 84px; }
.answer-field { margin-top: 21px; }
.answer-input { min-height: 260px; }
.word-count { display: flex; justify-content: space-between; align-items: center; gap: 16px; color: #999; font-size: 11px; margin-top: 12px; }
.word-count strong { color: #444; white-space: nowrap; }
.word-count strong.over { color: #bb3434; }
.limit-field { margin-top: 21px; max-width: 360px; }
.bottom-panel { display: flex; align-items: center; justify-content: space-between; gap: 24px; margin-top: 20px; padding: 24px 30px; }
.save-info strong { display: block; margin-top: 10px; font-size: 15px; }
.save-info p { max-width: 580px; color: #888; font-size: 11px; line-height: 1.8; margin: 8px 0 0; }
.save-info .notice { font-weight: 700; color: #2c6850; }
.save-info .notice.error { color: #bb3434; }
.actions { display: flex; flex-wrap: wrap; gap: 9px; justify-content: flex-end; flex-shrink: 0; }
.actions button { font: inherit; font-size: 12px; font-weight: 700; padding: 13px 15px; border-radius: 5px; cursor: pointer; }
.reset-button { color: #777; border: 1px solid #dedede; background: #fff; }
.save-button { background: #111; color: #fff; border: 1px solid #111; }
.analysis-button { color: #fff; border: 1px solid #2b66c3; background: #2b66c3; }
.analysis-button:hover:not(:disabled) { background: #1b4f9f; }
.analysis-button:disabled { cursor: not-allowed; opacity: .6; }
@media (max-width: 850px) { .page-heading { align-items: flex-start; flex-direction: column; } .editor-layout { grid-template-columns: 1fr; } .question-buttons { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); } .bottom-panel { flex-direction: column; align-items: stretch; } .actions { justify-content: stretch; } .actions button { flex: 1; } }
@media (max-width: 520px) { .topbar { padding: 0 16px; } .brand { gap: 4px; font-size: 15px; } .home-link { padding: 9px; font-size: 11px; } .main-content { width: calc(100% - 26px); padding-top: 25px; } .target-card,.writing-card,.bottom-panel { padding: 20px; } .target-inputs { grid-template-columns: 1fr; } .question-buttons { grid-template-columns: 1fr; } .word-count { align-items: flex-start; flex-direction: column; gap: 4px; } .actions { flex-direction: column; } }
</style>
