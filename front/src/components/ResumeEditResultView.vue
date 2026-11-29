<script setup>
import { computed, ref } from 'vue'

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
  if (!window.confirm('저장된 초안의 이 문항 답변을 첨삭본으로 바꿀까요? 기존 답변은 되돌릴 수 없어요.')) return

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (saved?.version !== 1 || !Array.isArray(saved.entries)) {
      throw new Error('저장된 초안이 없습니다.')
    }
    const target = saved.entries.find(item => item?.id === editedEntry.value.id)
    if (!target || target.answer !== editedEntry.value.answer) {
      throw new Error('저장된 초안이 첨삭 당시와 다릅니다.')
    }
    target.answer = edit.value.revisedAnswer
    saved.savedAt = new Date().toISOString()
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
    applied.value = true
    setNotice('초안에 첨삭본을 반영했어요. 자기소개서 분석이나 다시 첨삭하기에서 이어서 수정할 수 있어요.')
  } catch (error) {
    console.error('첨삭본 반영 오류:', error)
    setNotice('초안에 반영하지 못했어요. 첨삭 이후 초안이 바뀌었다면 복사해서 직접 붙여 넣어 주세요.', 'error')
  }
}
</script>

<template>
  <div class="edit-result-page">
    <header class="topbar">
      <strong class="brand" aria-label="AI Career Coach">
        <span>AI</span><span class="brand-accent">CAREER</span><span>COACH</span>
      </strong>
      <button type="button" class="home-link" @click="emit('back')">← 홈</button>
    </header>

    <main class="content">
      <div class="headline">
        <div>
          <h1>AI 자기소개서 첨삭 결과</h1>
          <p>사실은 그대로 두고 문장과 구성을 다듬었어요.</p>
        </div>
        <span class="result-pill">첨삭 완료</span>
      </div>

      <section class="target-strip" aria-label="첨삭 대상">
        <div>
          <small>지원 기업</small>
          <strong>{{ result.company }}</strong>
        </div>
        <div>
          <small>지원 직무</small>
          <strong>{{ result.position }}</strong>
        </div>
        <div>
          <small>첨삭한 문항</small>
          <strong>문항 {{ String(editedIndex).padStart(2, '0') }}</strong>
        </div>
        <div>
          <small>글자 수</small>
          <strong>
            {{ (edit.originalLength || 0).toLocaleString('ko-KR') }}자 → {{ (edit.revisedLength || 0).toLocaleString('ko-KR') }}자
            <span class="diff">({{ lengthDiff > 0 ? '+' : '' }}{{ lengthDiff.toLocaleString('ko-KR') }})</span>
          </strong>
        </div>
      </section>

      <p v-if="edit.charLimit && !edit.withinLimit" class="limit-warning" role="alert">
        첨삭본이 글자 수 제한({{ edit.charLimit.toLocaleString('ko-KR') }}자)을 넘었어요. 제출 전에 분량을 직접 줄여 주세요.
      </p>

      <section class="card">
        <div class="section-title"><h2>첨삭 요약</h2></div>
        <p class="summary">{{ edit.summary || '첨삭 내용을 확인할 수 없습니다.' }}</p>
      </section>

      <section v-if="editedEntry" class="card">
        <div class="section-title"><h2>원본과 첨삭본 비교</h2></div>
        <div class="original-question">{{ editedEntry.question }}</div>
        <div class="compare-grid">
          <article>
            <span class="compare-label">원본</span>
            <p class="answer-box original">{{ editedEntry.answer }}</p>
          </article>
          <article>
            <span class="compare-label revised-label">첨삭본</span>
            <p class="answer-box revised">{{ edit.revisedAnswer }}</p>
          </article>
        </div>
        <div class="compare-actions">
          <button type="button" class="ghost-button" @click="copyRevision">첨삭본 복사</button>
          <button type="button" class="solid-button" :disabled="applied" @click="applyRevision">
            {{ applied ? '초안에 반영됨' : '초안에 반영하기' }}
          </button>
        </div>
        <p v-if="notice" :class="['notice', noticeType]" role="status">{{ notice }}</p>
      </section>

      <section v-if="edit.changes?.length" class="card">
        <div class="section-title"><h2>주요 수정 내역</h2></div>
        <div class="change-list">
          <article v-for="(item, i) in edit.changes" :key="i" class="change">
            <span class="change-number">{{ String(i + 1).padStart(2, '0') }}</span>
            <p><strong>원문</strong>{{ item.original }}</p>
            <p class="revised-line"><strong>수정</strong>{{ item.revised }}</p>
            <p class="reason"><strong>이유</strong>{{ item.reason }}</p>
          </article>
        </div>
      </section>

      <section v-if="edit.needsConfirmation?.length" class="card">
        <div class="section-title"><h2>직접 보완하면 좋은 내용</h2></div>
        <ul class="plain-list"><li v-for="(item, i) in edit.needsConfirmation" :key="i">{{ item }}</li></ul>
        <p class="footnote">원본에 없는 경험이나 수치는 넣지 않았어요. 실제 내용으로 직접 채워 주세요.</p>
      </section>

      <section class="next-step">
        <div>
          <h2>첨삭본을 다듬고 점검해 보세요</h2>
          <p>초안에 반영한 뒤 다시 첨삭하거나, 분석으로 항목별 평가와 예상 질문을 확인해 보세요.</p>
        </div>
        <div class="buttons">
          <button type="button" class="edit-button" @click="emit('edit-again')">← 다시 첨삭하기</button>
          <button type="button" class="analysis-button" @click="emit('open-analysis')">자기소개서 분석하기 ↗</button>
        </div>
      </section>
      <p class="disclaimer">첨삭 결과는 참고용이며 실제 기업의 평가나 AI 작성 여부 판정이 아니에요. 제출 전에 사실과 맞는지 꼭 확인해 주세요.</p>
    </main>
  </div>
</template>

<style scoped>
.edit-result-page { min-height: 100dvh; background: #f7f7f7; color: #111; }
.topbar { min-height: 76px; padding: 0 clamp(22px,5vw,80px); background: #fff; border-bottom: 1px solid #e8e8e8; display: flex; justify-content: space-between; align-items: center; gap: 15px; }
.brand { display: inline-flex; align-items: center; gap: 5px; font-size: var(--fs-xl); letter-spacing: -.5px; font-weight: var(--fw-extrabold); white-space: nowrap; }
.brand-accent { color: #2b66c3; }
.home-link { padding: 10px 15px; background: #fff; border: 1px solid #ddd; border-radius: 6px; font-size: var(--fs-sm); font-weight: var(--fw-semibold); cursor: pointer; }
.content { width: min(1160px,calc(100% - 42px)); margin: 0 auto; padding: 46px 0 72px; }
.eyebrow { display: block; color: #999; font-size: var(--fs-2xs); font-weight: var(--fw-extrabold); letter-spacing: 1.5px; }
.headline { display: flex; justify-content: space-between; align-items: center; gap: 20px; margin-bottom: 23px; }
.headline h1 { margin: 0 0 9px; font-size: var(--fs-fluid-title); letter-spacing: -1.1px; }
.headline p { color: #888; font-size: var(--fs-md); margin: 0; }
.result-pill { background: #eaf2ff; color: #285eaa; padding: 8px 12px; border-radius: 20px; white-space: nowrap; font-size: var(--fs-xs); font-weight: var(--fw-bold); }
.target-strip { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 14px; background: #171717; color: #fff; border-radius: 9px; padding: 25px 29px; margin-bottom: 18px; }
.target-strip div { min-width: 0; display: flex; flex-direction: column; gap: 9px; }
.target-strip small { color: #a9a9a9; font-size: var(--fs-xs); }
.target-strip strong { font-size: var(--fs-lg); overflow-wrap: anywhere; }
.target-strip .diff { color: #9cbdf0; font-size: var(--fs-sm); font-weight: var(--fw-semibold); }
.limit-warning { background: #fdeaea; color: #aa3434; border-radius: 7px; padding: 14px 18px; font-size: var(--fs-sm); font-weight: var(--fw-bold); margin: 0 0 17px; }
.card { background: #fff; border: 1px solid #e5e5e5; border-radius: 9px; margin-bottom: 17px; padding: 28px 30px; min-width: 0; }
.section-title { margin-bottom: 18px; }
.section-title h2 { font-size: var(--fs-xl); margin: 0; letter-spacing: -.5px; }
.summary { color: #444; line-height: 1.9; font-size: var(--fs-base); white-space: pre-wrap; margin: 0; }
.original-question { margin: 0 0 16px; font-size: var(--fs-base); font-weight: var(--fw-bold); line-height: 1.7; }
.compare-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 14px; }
.compare-grid article { min-width: 0; }
.compare-label { display: inline-block; font-size: var(--fs-xs); font-weight: var(--fw-bold); color: #777; margin-bottom: 9px; }
.compare-label.revised-label { color: #2b66c3; }
.answer-box { margin: 0; border-radius: 6px; padding: 19px; white-space: pre-wrap; overflow-wrap: anywhere; font-size: var(--fs-md); line-height: 1.9; }
.answer-box.original { background: #f8f8f8; color: #666; }
.answer-box.revised { background: #f0f5fd; color: #222; }
.compare-actions { display: flex; justify-content: flex-end; gap: 9px; margin-top: 16px; }
.compare-actions button { font-size: var(--fs-sm); font-weight: var(--fw-bold); padding: 12px 15px; border-radius: 5px; cursor: pointer; }
.ghost-button { background: #fff; color: #333; border: 1px solid #dedede; }
.solid-button { background: #2b66c3; color: #fff; border: 1px solid #2b66c3; }
.solid-button:disabled { opacity: .6; cursor: not-allowed; }
.notice { margin: 12px 0 0; text-align: right; font-size: var(--fs-xs); font-weight: var(--fw-bold); color: #2c6850; }
.notice.error { color: #bb3434; }
.change-list { display: grid; gap: 12px; }
.change { border: 1px solid #ececec; border-radius: 7px; padding: 18px 20px; }
.change-number { font-size: var(--fs-xs); font-weight: var(--fw-bold); color: #2b66c3; }
.change p { color: #555; font-size: var(--fs-md); line-height: 1.8; margin: 12px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.change p strong { display: inline-block; margin-right: 12px; color: #111; }
.change .revised-line { background: #f0f5fd; border-radius: 6px; padding: 13px; }
.change .reason { color: #777; font-size: var(--fs-sm); }
.plain-list { padding-left: 20px; margin: 0; color: #444; font-size: var(--fs-md); line-height: 1.9; }
.plain-list li + li { margin-top: 9px; }
.footnote { display: block; color: #999; font-size: var(--fs-xs); line-height: 1.8; margin-top: 12px; }
.next-step { background: #171717; color: #fff; border-radius: 10px; padding: 34px; margin-top: 15px; display: flex; justify-content: space-between; align-items: center; gap: 30px; }
.next-eyebrow { color: #9cbdf0; font-size: var(--fs-xs); letter-spacing: 1px; font-weight: var(--fw-bold); }
.next-step h2 { font-size: var(--fs-3xl); letter-spacing: -.6px; margin: 0 0 12px; }
.next-step p { color: #c5c5c5; font-size: var(--fs-sm); line-height: 1.8; max-width: 580px; }
.buttons { display: flex; flex-direction: column; gap: 10px; min-width: 238px; }
.buttons button { border: 1px solid; border-radius: 6px; padding: 15px 17px; font-size: var(--fs-sm); font-weight: var(--fw-bold); cursor: pointer; }
.edit-button { background: transparent; color: #fff; border-color: #666 !important; }
.analysis-button { background: #fff; color: #111; border-color: #fff !important; }
.analysis-button:hover { background: #e8eef9; }
.disclaimer { font-size: var(--fs-xs); line-height: 1.8; color: #888; padding: 0 2px; margin-top: 18px; }
@media(max-width:830px) { .target-strip { grid-template-columns: repeat(2,minmax(0,1fr)); } .compare-grid { grid-template-columns: 1fr; } .next-step { flex-direction: column; align-items: stretch; } .buttons { width: 100%; flex-direction: row; } .buttons button { flex:1; } }
@media(max-width:580px) { .topbar { padding: 0 16px; } .brand { font-size: var(--fs-lg); } .content { width: calc(100% - 26px); padding-top: 26px; } .headline { align-items: flex-start; flex-direction: column; } .target-strip { grid-template-columns: 1fr; padding: 20px; } .card { padding: 20px; } .compare-actions { flex-direction: column; } .notice { text-align: left; } .next-step { padding: 22px; } .buttons { flex-direction: column; } }
</style>
