<script setup>
// 채용공고로 맞춤 질문 (면접 설정의 선택 단계)
// ① 공고 붙여넣기 → ② 핵심 역량 뽑기(AI, 공고 인용 포함·서버가 원문 대조) → ③ 확인·수정 → ④ "이 역량으로 면접 질문 만들기" 체크
// 체크해야만 면접에 반영합니다(자동 확정 없음). 공고를 고치면 체크가 풀리고 역량을 다시 뽑아야 해요.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppButton from '../common/AppButton.vue'
import AppNotice from '../common/AppNotice.vue'
import ResumePrivacyNotice from '../resume/ResumePrivacyNotice.vue'
import { isDemoMode } from '../../demo/demoMode.js'
import { splitByEvidence } from '../../services/evaluationScore.mjs'
import { requestJobPostingAnalysis } from '../../services/jobPostingApi.js'
import { clearJobPostingDraft, loadJobPostingDraft, saveJobPostingDraft } from '../../services/jobPostingDraft.js'
import {
  POSTING_LIMITS, NAME_MAX, DESCRIPTION_MAX, MAX_TOTAL_COMPETENCIES, JOB_POSTING_STAGES, DEFENSE_NOTE,
  analysisMatchesPosting, buildJobContext, canAddCompetency, editableCompetencies, evidenceRanges, isEdited, nextUserId
} from '../../services/jobPostingStore.mjs'

const props = defineProps({
  company: { type: String, default: '' },
  position: { type: String, default: '' },
  disabled: { type: Boolean, default: false }
})
const emit = defineEmits(['change'])

const demo = isDemoMode()

const open = ref(false)
const posting = ref('')
const analysis = ref(null)
const competencies = ref([])
const confirmed = ref(false)
const loading = ref(false)
const message = ref('')
const messageTone = ref('error')
const originalOpen = ref(false)
let controller = null

const trimmedLength = computed(() => posting.value.trim().length)
const overLimit = computed(() => trimmedLength.value > POSTING_LIMITS.max)
const stale = computed(() => Boolean(analysis.value) && !analysisMatchesPosting(analysis.value, posting.value))
const context = computed(() => (confirmed.value && !stale.value ? buildJobContext(competencies.value) : null))
const removedCount = computed(() => analysis.value?.removedSentences?.length || 0)
const ranges = computed(() => evidenceRanges(posting.value, competencies.value))
const originalParts = computed(() => splitByEvidence(posting.value.trim(), ranges.value))
const rangeNumber = evidence => ranges.value.findIndex(r => r.start === evidence.start && r.end === evidence.end) + 1
const canConfirm = computed(() => !stale.value && Boolean(buildJobContext(competencies.value)))

watch(context, value => emit('change', value), { immediate: true })
watch(stale, value => { if (value) confirmed.value = false })
watch(canConfirm, value => { if (!value) confirmed.value = false })
watch([posting, analysis, competencies, confirmed], () => {
  if (!posting.value && !analysis.value && !competencies.value.length) {
    clearJobPostingDraft()
    return
  }
  saveJobPostingDraft({ posting: posting.value, analysis: analysis.value, competencies: competencies.value, confirmed: confirmed.value })
}, { deep: true })

onMounted(async () => {
  const saved = loadJobPostingDraft()
  if (saved) {
    posting.value = saved.posting
    analysis.value = saved.analysis
    competencies.value = saved.competencies
    confirmed.value = saved.confirmed
    open.value = Boolean(saved.posting)
  } else if (demo) {
    const { loadDemoScenario } = await import(/* webpackChunkName: "demo" */ '../../demo/demoData.js')
    const scenario = await loadDemoScenario()
    posting.value = scenario.target?.jobPosting?.text || ''
  }
})
onBeforeUnmount(() => controller?.abort())

function setMessage(text, tone = 'error') {
  message.value = text
  messageTone.value = tone
}

async function analyze() {
  if (loading.value) return
  if (!props.company.trim() || !props.position.trim()) return setMessage('지원 기업과 직무를 먼저 입력해 주세요.')
  if (trimmedLength.value < POSTING_LIMITS.min) return setMessage(`공고를 ${POSTING_LIMITS.min}자 이상 붙여 주세요. 담당 업무·자격 요건 부분이 있어야 역량을 찾을 수 있어요.`)
  if (overLimit.value) return setMessage(`공고는 ${POSTING_LIMITS.max.toLocaleString('ko-KR')}자까지 분석할 수 있어요. (지금 ${trimmedLength.value.toLocaleString('ko-KR')}자) 담당 업무·자격 요건 부분만 붙여 주세요.`)
  controller?.abort()
  controller = new AbortController()
  const current = controller
  loading.value = true
  setMessage('')
  try {
    const result = await requestJobPostingAnalysis({ company: props.company, position: props.position, posting: posting.value }, current.signal)
    if (controller !== current) return
    analysis.value = result
    competencies.value = editableCompetencies(result)
    confirmed.value = false
    if (result.quality === 'no_requirements' || !result.competencies.length) {
      setMessage('공고에서 직무 요건을 찾지 못했어요. 담당 업무·자격 요건 부분을 붙여 주세요. 역량을 직접 추가하거나 공고 없이 면접을 시작해도 돼요.', 'info')
    }
  } catch (error) {
    if (controller !== current || error?.name === 'AbortError') return
    setMessage(error?.message || '공고에서 역량을 뽑지 못했어요. 잠시 후 다시 시도해 주세요.')
  } finally {
    if (controller === current) {
      loading.value = false
      controller = null
    }
  }
}

function removeCompetency(id) {
  competencies.value = competencies.value.filter(c => c.id !== id)
}
function addCompetency() {
  if (!canAddCompetency(competencies.value)) return
  competencies.value = [...competencies.value, { id: nextUserId(competencies.value), name: '', description: '', source: 'user', evidence: [] }]
}
function clearPosting() {
  if (!window.confirm('이 브라우저에 저장된 채용공고와 뽑은 역량을 지울까요?')) return
  controller?.abort()
  clearJobPostingDraft()
  posting.value = ''
  analysis.value = null
  competencies.value = []
  confirmed.value = false
  setMessage('채용공고를 지웠어요.', 'info')
}
</script>

<template>
  <section class="job-posting" aria-labelledby="job-posting-title">
    <button
      type="button"
      class="toggle"
      aria-controls="job-posting-body"
      :aria-expanded="open ? 'true' : 'false'"
      @click="open = !open"
    >
      <span id="job-posting-title" class="toggle-title">채용공고로 맞춤 질문 <span class="optional">선택</span></span>
      <span class="toggle-state">{{ context ? `역량 ${context.competencies.length}개 반영` : open ? '접기' : '펼치기' }}</span>
    </button>

    <div v-show="open" id="job-posting-body" class="body">
      <p class="intro">
        공고를 붙여 넣으면 AI가 핵심 역량을 뽑아요. 확인하고 체크하면 {{ JOB_POSTING_STAGES.join(' · ') }} 질문에 반영하고, 질문마다 근거가 된 공고 문장을 보여 드려요.
      </p>

      <label for="job-posting-text" class="field-label">채용공고</label>
      <textarea
        id="job-posting-text"
        v-model="posting"
        class="posting-input"
        rows="8"
        maxlength="8000"
        placeholder="담당 업무·자격 요건이 들어간 공고 내용을 붙여 넣어 주세요. 다른 사이트 주소(URL)는 읽지 않아요."
        :readonly="demo || loading || disabled"
        aria-describedby="job-posting-count job-posting-privacy-line job-posting-defense"
      />
      <div class="meta">
        <span id="job-posting-count" :class="['count', { over: overLimit }]">{{ trimmedLength.toLocaleString('ko-KR') }} / {{ POSTING_LIMITS.max.toLocaleString('ko-KR') }}자</span>
      </div>
      <ResumePrivacyNotice id="job-posting-privacy" variant="posting" purpose="역량 분석과 질문 생성" :texts="[posting]" />
      <p id="job-posting-defense" class="defense">공고 속에 AI에게 하는 지시처럼 보이는 문장은 따르지 않도록 지시하고 일부는 분석에서 빼요. {{ DEFENSE_NOTE }}</p>

      <div class="actions">
        <AppButton type="button" variant="secondary" size="sm" :loading="loading" :disabled="loading || disabled" @click="analyze">
          {{ loading ? '역량을 뽑고 있어요' : analysis ? '핵심 역량 다시 뽑기' : '핵심 역량 뽑기' }}
        </AppButton>
        <AppButton v-if="posting || analysis" type="button" variant="danger" size="sm" :disabled="loading || demo" @click="clearPosting">공고 지우기</AppButton>
      </div>
      <p v-if="loading" class="status" role="status">{{ demo ? '샘플 결과를 불러오고 있어요' : '공고를 분석하고 있어요 · 보통 5~15초 걸려요' }}</p>
      <AppNotice v-if="message" :tone="messageTone" class="notice">{{ message }}</AppNotice>
      <AppNotice v-if="stale" tone="info" class="notice">공고가 바뀌었어요. 역량을 다시 뽑아 주세요.</AppNotice>

      <template v-if="analysis && !stale">
        <AppNotice v-if="removedCount" tone="info" class="notice">
          AI에게 하는 지시처럼 보이는 문장 {{ removedCount }}개를 분석에서 뺐어요. {{ DEFENSE_NOTE }}
        </AppNotice>

        <h3 class="sub-title">핵심 역량 확인·수정</h3>
        <ul class="competencies">
          <li v-for="(item, index) in competencies" :key="item.id" class="competency">
            <div class="competency-head">
              <span class="competency-number">역량 {{ index + 1 }}</span>
              <span v-if="item.source === 'user'" class="tag">직접 입력 · 공고 근거 없음</span>
              <span v-else-if="isEdited(item)" class="tag">수정함</span>
              <button type="button" class="link-button" :disabled="demo" :aria-label="`역량 ${index + 1} 빼기`" @click="removeCompetency(item.id)">빼기</button>
            </div>
            <label :for="`job-competency-name-${item.id}`" class="mini-label">이름</label>
            <input :id="`job-competency-name-${item.id}`" v-model="item.name" type="text" :maxlength="NAME_MAX" :readonly="demo" placeholder="예: 데이터 기반 문제 정의" />
            <label :for="`job-competency-desc-${item.id}`" class="mini-label">설명</label>
            <input :id="`job-competency-desc-${item.id}`" v-model="item.description" type="text" :maxlength="DESCRIPTION_MAX" :readonly="demo" placeholder="공고에서 이 역량이 뜻하는 것" />
            <p v-for="evidence in item.evidence" :key="evidence.start" class="evidence">
              <span class="evidence-label">{{ isEdited(item) ? '원래 공고 근거' : '공고 근거' }} {{ rangeNumber(evidence) }}</span>“{{ evidence.text }}”
            </p>
          </li>
        </ul>
        <button v-if="!demo && canAddCompetency(competencies)" type="button" class="link-button add" @click="addCompetency">+ 역량 직접 추가 (최대 {{ MAX_TOTAL_COMPETENCIES }}개)</button>

        <button type="button" class="link-button" aria-controls="job-posting-original" :aria-expanded="originalOpen ? 'true' : 'false'" @click="originalOpen = !originalOpen">
          공고 원문에서 근거 {{ originalOpen ? '접기' : '보기' }}
        </button>
        <p v-show="originalOpen" id="job-posting-original" class="original">
          <template v-for="(part, i) in originalParts" :key="i">
            <mark v-if="part.evidenceIndex !== null" class="evidence-mark">{{ part.text }}<span class="evidence-ref">[근거 {{ part.evidenceIndex + 1 }}]</span></mark>
            <template v-else>{{ part.text }}</template>
          </template>
        </p>

        <label :class="['confirm', { disabled: !canConfirm }]">
          <input v-model="confirmed" type="checkbox" :disabled="!canConfirm || disabled" />
          <span>이 역량으로 면접 질문 만들기</span>
        </label>
        <p class="limits">
          역량은 AI가 공고에서 뽑은 것이라 실제 채용 기준과 다를 수 있어요. 공고에 없는 요건이나 회사 정보는 질문에 쓰지 않도록 지시하고, 질문 근거는 확정한 역량의 공고 문장 안에서만 표시해요.
        </p>
      </template>
    </div>
  </section>
</template>

<style scoped src="../../styles/evaluation.css"></style>
<style scoped>
.job-posting { border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface); }
.toggle {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4);
  border: 0;
  background: none;
  color: var(--color-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.toggle:focus-visible { outline: none; border-radius: var(--radius-md); box-shadow: var(--focus-ring); }
.toggle-title { font-size: var(--fs-sm); font-weight: var(--fw-bold); }
.optional { margin-left: var(--space-1); padding: 0 var(--space-2); border-radius: var(--radius-pill); background: var(--color-surface-muted); color: var(--color-text-secondary); font-size: var(--fs-2xs); }
.toggle-state { color: var(--color-brand-hover); font-size: var(--fs-xs); font-weight: var(--fw-bold); white-space: nowrap; }
.body { display: grid; gap: var(--space-2); padding: 0 var(--space-4) var(--space-4); }
.intro, .defense, .limits, .status { margin: 0; color: var(--color-text-secondary); font-size: var(--fs-sm); line-height: 1.7; word-break: keep-all; }
.field-label { color: var(--color-text); font-size: var(--fs-sm); font-weight: var(--fw-semibold); }
.posting-input, input[type='text'] {
  width: 100%;
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-size: var(--fs-md);
  line-height: 1.8;
}
.posting-input { resize: vertical; }
.posting-input:focus, input[type='text']:focus { outline: none; border-color: var(--color-brand); box-shadow: var(--focus-ring); }
.meta { display: flex; justify-content: flex-end; }
.count { color: var(--color-text-secondary); font-size: var(--fs-xs); }
.count.over { color: var(--color-error); font-weight: var(--fw-bold); }
.actions { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.notice { margin: 0; }
.sub-title { margin: var(--space-2) 0 0; font-size: var(--fs-sm); }
.competencies { display: grid; gap: var(--space-3); margin: 0; padding: 0; list-style: none; }
.competency { display: grid; gap: var(--space-1); padding: var(--space-3); border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-bg); }
.competency-head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
.competency-number { font-size: var(--fs-sm); font-weight: var(--fw-bold); }
.tag { padding: 0 var(--space-2); border: 1px solid var(--color-border-strong); border-radius: var(--radius-pill); color: var(--color-text-secondary); font-size: var(--fs-2xs); font-weight: var(--fw-bold); line-height: 1.8; }
.competency-head .link-button { margin-left: auto; }
.mini-label { color: var(--color-text-secondary); font-size: var(--fs-xs); font-weight: var(--fw-bold); }
.evidence { margin: var(--space-1) 0 0; color: var(--color-text-secondary); font-size: var(--fs-sm); line-height: 1.7; word-break: keep-all; overflow-wrap: anywhere; }
.evidence-label { margin-right: var(--space-2); color: var(--color-text); font-weight: var(--fw-bold); }
.add, .body > .link-button { justify-self: start; }
.original { margin: 0; padding: var(--space-3); border-radius: var(--radius-md); background: var(--color-surface-muted); color: var(--color-text); font-size: var(--fs-sm); line-height: 1.9; white-space: pre-wrap; word-break: keep-all; overflow-wrap: anywhere; }
.confirm { display: flex; align-items: center; gap: var(--space-2); margin-top: var(--space-2); color: var(--color-text); font-size: var(--fs-md); font-weight: var(--fw-bold); cursor: pointer; }
.confirm.disabled { color: var(--color-text-secondary); cursor: default; }
.confirm input { width: var(--space-4); height: var(--space-4); accent-color: var(--color-brand); }
.link-button:disabled { color: var(--color-text-secondary); cursor: default; text-decoration: none; }
</style>
