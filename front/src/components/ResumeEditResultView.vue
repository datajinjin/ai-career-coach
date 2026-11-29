<script setup>
import AppDemoTag from './common/AppDemoTag.vue'
import { isDemoMode } from '../demo/demoMode.js'
import { appLocalStorage } from '../services/appStorage.js'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import AppHeader from './common/AppHeader.vue'
import AppFooter from './common/AppFooter.vue'
import AppCard from './common/AppCard.vue'
import AppButton from './common/AppButton.vue'
import AppNotice from './common/AppNotice.vue'
import AppEmptyState from './common/AppEmptyState.vue'
import { loadRevisionBackup, removeRevisionBackup, saveRevisionBackup } from '../services/resumeRevisionBackup.js'

const demo = isDemoMode()

// AI 첨삭 완료 시 App.vue로부터 첨삭 결과를 전달받습니다.
// ResumeAnalysisResultView(분석 결과)와 같은 구조입니다.
const props = defineProps({
  result: { type: Object, required: true }
})
const emit = defineEmits(['back', 'edit-again', 'open-analysis'])

// ResumeCoachView / ResumeEditView와 같은 초안 저장 키
const STORAGE_KEY = 'ai_career_coach_resume_draft_v1'

const edit = computed(() => props.result?.edit || {})
const entries = computed(() => Array.isArray(props.result?.entries) ? props.result.entries : [])
const editedEntry = computed(() =>
  entries.value.find(item => item.id === props.result?.selectedEntryId) || entries.value[0] || null
)
const editedIndex = computed(() => Math.max(1, entries.value.findIndex(item => item.id === editedEntry.value?.id) + 1))
const lengthDiff = computed(() => (edit.value.revisedLength || 0) - (edit.value.originalLength || 0))

// ===== 화면 표시용 정리 =====
// 실제 AI 응답에 빈 항목이나 빠진 필드가 있어도 화면이 깨지지 않도록, 보여 주기 전에만 걸러 냅니다.
const text = value => (typeof value === 'string' ? value.trim() : '')
const list = value => (Array.isArray(value) ? value : [])
const summary = computed(() => text(edit.value.summary))
const revisedText = computed(() => (typeof edit.value.revisedAnswer === 'string' ? edit.value.revisedAnswer : ''))
const hasRevision = computed(() => Boolean(revisedText.value.trim()))
const changes = computed(() => list(edit.value.changes)
  .filter(item => item && (text(item.original) || text(item.revised) || text(item.reason)))
  .map(item => ({ original: text(item.original), revised: text(item.revised), reason: text(item.reason) })))
const needsConfirmation = computed(() => list(edit.value.needsConfirmation).map(text).filter(Boolean))
const hasLengths = computed(() => Number.isFinite(edit.value.originalLength) && Number.isFinite(edit.value.revisedLength))
const metaItems = computed(() => [
  text(props.result?.company),
  text(props.result?.position),
  `문항 ${String(editedIndex.value).padStart(2, '0')}`
].filter(Boolean))

// 본문에서 수정 내역의 문장을 찾아 번호와 함께 강조합니다. 찾지 못한 문장은 강조하지 않습니다.
function segmentText(source, key) {
  const value = typeof source === 'string' ? source : ''
  const marks = []
  changes.value.forEach((item, index) => {
    const phrase = item[key]
    if (!phrase || phrase.length < 4) return
    const start = value.indexOf(phrase)
    if (start < 0) return
    const end = start + phrase.length
    if (marks.some(mark => start < mark.end && end > mark.start)) return
    marks.push({ start, end, number: index + 1 })
  })
  marks.sort((a, b) => a.start - b.start)
  const segments = []
  let cursor = 0
  marks.forEach(mark => {
    if (mark.start > cursor) segments.push({ text: value.slice(cursor, mark.start) })
    segments.push({ text: value.slice(mark.start, mark.end), number: mark.number })
    cursor = mark.end
  })
  if (cursor < value.length) segments.push({ text: value.slice(cursor) })
  return segments
}
const originalSegments = computed(() => segmentText(editedEntry.value?.answer, 'original'))
const revisedSegments = computed(() => segmentText(revisedText.value, 'revised'))
const highlightCount = computed(() => revisedSegments.value.filter(item => item.number).length)

// 좁은 화면(720px 미만)에서는 원본·첨삭본을 탭으로 하나씩 보여 줍니다.
const NARROW_QUERY = '(max-width: 719px)'
const isNarrow = ref(false)
const compareTab = ref('revised')
let narrowMedia = null
const syncNarrow = () => { isNarrow.value = Boolean(narrowMedia?.matches) }
onMounted(() => {
  narrowMedia = window.matchMedia?.(NARROW_QUERY) || null
  syncNarrow()
  narrowMedia?.addEventListener?.('change', syncNarrow)
})
onBeforeUnmount(() => narrowMedia?.removeEventListener?.('change', syncNarrow))
function onTabKeydown(event) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  compareTab.value = compareTab.value === 'revised' ? 'original' : 'revised'
  document.getElementById(`compare-tab-${compareTab.value}`)?.focus()
}

// 수정 내역 접기·펼치기
const CHANGES_OPEN = 3
const changesExpanded = ref(false)
const visibleChanges = computed(() => changes.value.slice(0, CHANGES_OPEN))
const hiddenChanges = computed(() => changes.value.slice(CHANGES_OPEN))

const notice = ref('')
const noticeType = ref('success')
const applied = ref(false)

function setNotice(message, type = 'success') {
  notice.value = message
  noticeType.value = type
}

async function copyRevision() {
  try {
    await navigator.clipboard.writeText(edit.value.revisedAnswer || '')
    setNotice('첨삭본을 클립보드에 복사했어요.')
  } catch (error) {
    console.error('첨삭본 복사 오류:', error)
    setNotice('복사하지 못했어요. 첨삭본을 직접 선택해 복사해 주세요.', 'error')
  }
}

// 브라우저에 저장된 초안에서 해당 문항의 답변을 첨삭본으로 바꿉니다.
function applyRevision() {
  if (applied.value || !editedEntry.value || !edit.value.revisedAnswer) return
  if (!window.confirm('저장된 초안의 이 문항 답변을 첨삭본으로 바꿀까요? 반영한 뒤 \'되돌리기\'로 원래 답변을 복구할 수 있어요.')) return

  try {
    const saved = JSON.parse(appLocalStorage().getItem(STORAGE_KEY) || 'null')
    if (saved?.version !== 1 || !Array.isArray(saved.entries)) {
      throw new Error('저장된 초안이 없습니다.')
    }
    const target = saved.entries.find(item => item?.id === editedEntry.value.id)
    if (!target || target.answer !== editedEntry.value.answer) {
      throw new Error('저장된 초안이 첨삭 당시와 다릅니다.')
    }
    target.answer = edit.value.revisedAnswer
    saved.savedAt = new Date().toISOString()
    appLocalStorage().setItem(STORAGE_KEY, JSON.stringify(saved))
    applied.value = true
    setNotice('초안에 첨삭본을 반영했어요. 자기소개서 분석이나 다시 첨삭하기에서 이어서 수정할 수 있어요.')
  } catch (error) {
    console.error('첨삭본 반영 오류:', error)
    setNotice('초안에 반영하지 못했어요. 첨삭 이후 초안이 바뀌었다면 복사해서 직접 붙여 넣어 주세요.', 'error')
  }
}

// ===== 되돌리기 (반영 직전의 원래 답변 보관·복구) =====
// 기존 applyRevision()은 그대로 호출하고, 반영에 성공했을 때만 원래 답변을 보관합니다.
const backupAvailable = ref(false)
const applyButton = ref(null)
const revertButton = ref(null)
const RESTORE_HINT = '원래 답변은 아래 "원본 (전)" 칸에서 복사할 수 있어요.'

function focusButton(target) {
  nextTick(() => target.value?.$el?.focus?.())
}

function applyWithBackup() {
  const entry = editedEntry.value
  const originalAnswer = entry?.answer
  const revisedAnswer = edit.value.revisedAnswer
  const wasApplied = applied.value

  applyRevision()
  if (wasApplied || !applied.value || !entry) return

  // applyRevision()이 "저장된 답변 === 첨삭 당시 답변"을 확인한 뒤 반영했으므로,
  // originalAnswer는 반영 직전 초안에 있던 답변과 같습니다.
  backupAvailable.value = saveRevisionBackup(entry.id, originalAnswer, revisedAnswer)
  if (backupAvailable.value) {
    focusButton(revertButton)
  } else {
    setNotice('초안에 첨삭본을 반영했어요. 다만 되돌리기용 보관본을 저장하지 못해 되돌리기는 할 수 없어요.', 'error')
  }
}

function revertRevision() {
  const entry = editedEntry.value
  if (!applied.value || !entry) return

  const backup = loadRevisionBackup(entry.id)
  if (!backup) {
    backupAvailable.value = false
    setNotice(`되돌리기용 보관본을 찾지 못했어요. ${RESTORE_HINT}`, 'error')
    return
  }
  if (!window.confirm('반영을 취소하고 원래 답변으로 되돌릴까요?')) return

  try {
    const saved = JSON.parse(appLocalStorage().getItem(STORAGE_KEY) || 'null')
    if (saved?.version !== 1 || !Array.isArray(saved.entries)) {
      throw new Error('저장된 초안이 없습니다.')
    }
    const target = saved.entries.find(item => item?.id === entry.id)
    // 반영 이후 사용자가 초안을 바꿨다면 덮어쓰지 않습니다. (보관본은 그대로 둡니다)
    if (!target || target.answer !== backup.revisedAnswer) {
      setNotice(`반영 이후 초안이 바뀌어 되돌리지 않았어요. ${RESTORE_HINT}`, 'error')
      return
    }
    target.answer = backup.originalAnswer
    saved.savedAt = new Date().toISOString()
    appLocalStorage().setItem(STORAGE_KEY, JSON.stringify(saved))
    removeRevisionBackup(entry.id)
    backupAvailable.value = false
    applied.value = false
    setNotice('원래 답변으로 되돌렸어요. 필요하면 다시 반영할 수 있어요.')
    focusButton(applyButton)
  } catch (error) {
    console.error('첨삭본 되돌리기 오류:', error)
    setNotice(`되돌리지 못했어요. ${RESTORE_HINT}`, 'error')
  }
}
</script>

<template>
  <div class="result-page">
    <AppHeader show-home @home="emit('back')" />

    <main class="content">
      <header class="page-head">
        <p class="page-kicker">첨삭 완료</p>
        <h1>AI 자기소개서 첨삭 결과</h1>
        <AppDemoTag v-if="demo" />
        <ul v-if="metaItems.length" class="meta-list" aria-label="첨삭 대상">
          <li v-for="item in metaItems" :key="item">{{ item }}</li>
        </ul>
      </header>

      <p v-if="edit.charLimit && edit.withinLimit === false" class="limit-warning" role="alert">
        첨삭본이 글자 수 제한({{ Number(edit.charLimit).toLocaleString('ko-KR') }}자)을 넘었어요. 제출 전에 분량을 직접 줄여 주세요.
      </p>

      <!-- 1. 핵심 요약과 다음 행동 -->
      <AppCard class="summary-card" padding="lg" aria-labelledby="edit-summary-title">
        <h2 id="edit-summary-title" class="card-title">첨삭 요약</h2>
        <p class="lead">{{ summary || '첨삭 요약을 받지 못했어요. 아래 비교에서 바뀐 내용을 확인해 주세요.' }}</p>
        <ul v-if="hasLengths || edit.charLimit" class="tally" aria-label="글자 수">
          <li v-if="hasLengths" class="badge neutral">
            {{ edit.originalLength.toLocaleString('ko-KR') }}자 → {{ edit.revisedLength.toLocaleString('ko-KR') }}자
            ({{ lengthDiff > 0 ? '+' : '' }}{{ lengthDiff.toLocaleString('ko-KR') }}자)
          </li>
          <li v-if="edit.charLimit && edit.withinLimit !== false" class="badge good">{{ Number(edit.charLimit).toLocaleString('ko-KR') }}자 제한 이내</li>
        </ul>
        <div class="summary-actions">
          <AppButton v-if="applied && backupAvailable" ref="revertButton" variant="secondary" size="lg" @click="revertRevision">
            되돌리기
          </AppButton>
          <AppButton v-else ref="applyButton" size="lg" :disabled="applied || !hasRevision" @click="applyWithBackup">
            {{ applied ? '초안에 반영됨 ✓' : '초안에 반영하기' }}
          </AppButton>
          <AppButton variant="secondary" size="lg" :disabled="!hasRevision" @click="copyRevision">첨삭본 복사</AppButton>
          <span v-if="applied && backupAvailable" class="applied-status">초안에 반영했어요 ✓</span>
        </div>
        <AppNotice v-if="notice" class="notice" :tone="noticeType === 'error' ? 'error' : 'success'">{{ notice }}</AppNotice>
      </AppCard>

      <!-- 2. 전/후 비교 -->
      <AppCard v-if="editedEntry" class="section" aria-labelledby="edit-compare-title">
        <div class="card-title-row">
          <h2 id="edit-compare-title" class="card-title">원본과 첨삭본 비교</h2>
          <span v-if="highlightCount" class="count">바뀐 문장 {{ highlightCount }}곳 표시</span>
        </div>
        <p v-if="editedEntry.question" class="compare-question">{{ editedEntry.question }}</p>

        <AppEmptyState
          v-if="!hasRevision"
          title="첨삭본을 받지 못했어요"
          description="AI 응답에 수정본이 없었어요. 다시 첨삭해 보세요."
        >
          <template #actions>
            <AppButton variant="secondary" @click="emit('edit-again')">다시 첨삭하기</AppButton>
          </template>
        </AppEmptyState>

        <template v-else>
          <div v-if="isNarrow" class="compare-tabs" role="tablist" aria-label="비교할 글 선택">
            <button
              id="compare-tab-revised"
              type="button"
              role="tab"
              :aria-selected="compareTab === 'revised' ? 'true' : 'false'"
              aria-controls="compare-panel-revised"
              :tabindex="compareTab === 'revised' ? 0 : -1"
              :class="['compare-tab', { active: compareTab === 'revised' }]"
              @click="compareTab = 'revised'"
              @keydown="onTabKeydown"
            >첨삭본 (후)</button>
            <button
              id="compare-tab-original"
              type="button"
              role="tab"
              :aria-selected="compareTab === 'original' ? 'true' : 'false'"
              aria-controls="compare-panel-original"
              :tabindex="compareTab === 'original' ? 0 : -1"
              :class="['compare-tab', { active: compareTab === 'original' }]"
              @click="compareTab = 'original'"
              @keydown="onTabKeydown"
            >원본 (전)</button>
          </div>

          <div class="compare-grid">
            <section
              v-show="!isNarrow || compareTab === 'original'"
              id="compare-panel-original"
              class="compare-panel original"
              :role="isNarrow ? 'tabpanel' : undefined"
              :aria-labelledby="isNarrow ? 'compare-tab-original' : undefined"
              :aria-label="isNarrow ? undefined : '원본'"
            >
              <h3 v-if="!isNarrow" class="compare-label">원본 (전)</h3>
              <p class="compare-text">
                <template v-for="(part, i) in originalSegments" :key="'o' + i">
                  <mark v-if="part.number" class="mark mark-before"><span class="visually-hidden">수정 {{ part.number }} 전: </span>{{ part.text }}<sup aria-hidden="true">{{ part.number }}</sup></mark>
                  <template v-else>{{ part.text }}</template>
                </template>
              </p>
            </section>
            <section
              v-show="!isNarrow || compareTab === 'revised'"
              id="compare-panel-revised"
              class="compare-panel revised"
              :role="isNarrow ? 'tabpanel' : undefined"
              :aria-labelledby="isNarrow ? 'compare-tab-revised' : undefined"
              :aria-label="isNarrow ? undefined : '첨삭본'"
            >
              <h3 v-if="!isNarrow" class="compare-label">첨삭본 (후)</h3>
              <p class="compare-text">
                <template v-for="(part, i) in revisedSegments" :key="'r' + i">
                  <mark v-if="part.number" class="mark mark-after"><span class="visually-hidden">수정 {{ part.number }}: </span>{{ part.text }}<sup aria-hidden="true">{{ part.number }}</sup></mark>
                  <template v-else>{{ part.text }}</template>
                </template>
              </p>
            </section>
          </div>
        </template>
      </AppCard>

      <!-- 3. 수정 내역 (이유 우선) -->
      <AppCard v-if="changes.length" class="section" aria-labelledby="edit-changes-title">
        <div class="card-title-row">
          <h2 id="edit-changes-title" class="card-title">주요 수정 내역</h2>
          <span class="count">{{ changes.length }}개</span>
        </div>
        <ol class="item-list">
          <li v-for="(item, i) in visibleChanges" :key="'v' + i" class="item">
            <span class="item-number" aria-hidden="true">{{ i + 1 }}</span>
            <div class="item-body">
              <h3 class="item-title">{{ item.reason || '수정한 문장' }}</h3>
              <p v-if="item.original" class="before"><span class="tag">전</span>{{ item.original }}</p>
              <p v-if="item.revised" class="highlight after"><span class="tag">후</span>{{ item.revised }}</p>
            </div>
          </li>
        </ol>
        <template v-if="hiddenChanges.length">
          <ol v-show="changesExpanded" id="edit-more-changes" class="item-list more" :start="CHANGES_OPEN + 1">
            <li v-for="(item, i) in hiddenChanges" :key="'h' + i" class="item">
              <span class="item-number" aria-hidden="true">{{ i + CHANGES_OPEN + 1 }}</span>
              <div class="item-body">
                <h3 class="item-title">{{ item.reason || '수정한 문장' }}</h3>
                <p v-if="item.original" class="before"><span class="tag">전</span>{{ item.original }}</p>
                <p v-if="item.revised" class="highlight after"><span class="tag">후</span>{{ item.revised }}</p>
              </div>
            </li>
          </ol>
          <button
            type="button"
            class="toggle"
            aria-controls="edit-more-changes"
            :aria-expanded="changesExpanded ? 'true' : 'false'"
            @click="changesExpanded = !changesExpanded"
          >
            {{ changesExpanded ? '접기' : `수정 내역 ${hiddenChanges.length}개 더 보기` }}
            <span class="toggle-icon" aria-hidden="true">{{ changesExpanded ? '−' : '+' }}</span>
          </button>
        </template>
      </AppCard>

      <!-- 4. 제출 전 확인 -->
      <AppCard v-if="needsConfirmation.length" variant="muted" class="section confirm-card" aria-labelledby="edit-confirm-title">
        <h2 id="edit-confirm-title" class="card-title small">제출 전 직접 보완해 주세요</h2>
        <ul class="dot-list"><li v-for="(item, i) in needsConfirmation" :key="i">{{ item }}</li></ul>
        <p class="footnote">원본에 없는 경험이나 수치는 넣지 않았어요. 실제 내용으로 직접 채워 주세요.</p>
      </AppCard>

      <!-- 5. 다음 단계 -->
      <section class="next-step" aria-labelledby="edit-next-title">
        <div>
          <h2 id="edit-next-title">첨삭본을 다듬고 점검해 보세요</h2>
          <p>초안에 반영한 뒤 다시 첨삭하거나, 분석으로 항목별 평가와 예상 질문을 확인해 보세요.</p>
        </div>
        <div class="next-actions">
          <AppButton size="lg" @click="emit('open-analysis')">자기소개서 분석하기 <template #trailing>↗</template></AppButton>
          <AppButton variant="secondary" on-dark size="lg" @click="emit('edit-again')">다시 첨삭하기</AppButton>
        </div>
      </section>
      <p class="disclaimer">첨삭 결과는 참고용이며 실제 기업의 평가나 AI 작성 여부 판정이 아니에요. 제출 전에 사실과 맞는지 꼭 확인해 주세요.</p>
    </main>
    <AppFooter />
  </div>
</template>

<style scoped src="../styles/result-page.css"></style>
