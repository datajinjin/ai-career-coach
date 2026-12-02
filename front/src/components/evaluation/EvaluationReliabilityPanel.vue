<script setup>
// 평가 신뢰성과 한계: 측정 결과(자기소개서·면접 답변)와 한계를 보여 주는 전체 화면 패널
// - 값은 data/evaluationReliability.json(backend의 npm run eval:publish가 만든 파일)에서만 읽습니다.
// - 리포트·결과 화면 위에 열어서 닫으면 원래 화면 상태가 그대로입니다. 새 API 호출·저장 없음.
// - 포커스: 열면 제목으로, Tab은 패널 안에서 순환, Esc·"돌아가기"로 닫히고 연 버튼으로 돌아갑니다.
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import AppNotice from '../common/AppNotice.vue'
import reliability from '../../data/evaluationReliability.json'
import resumeRubric from '../../data/resumeRubric.json'
import interviewRubric from '../../data/interviewRubric.json'
import { isDemoMode } from '../../demo/demoMode.js'
import { TARGET_TABS, GOAL_NOTE, NO_GOAL_NOTE, MEASURE_STEPS, agreementRows, hasGoals, keyNote, limitations, measurementFacts, metricRows } from '../../services/reliabilityView.mjs'

const props = defineProps({
  open: { type: Boolean, default: false },
  initialTarget: { type: String, default: 'resume' }
})
const emit = defineEmits(['close'])

const demo = isDemoMode()
// 채용공고 탭은 평가 영향에 쓴 면접 평가 기준을 보여 줍니다.
const rubrics = { resume: resumeRubric, interview: interviewRubric, jobPosting: interviewRubric }
const active = ref(props.initialTarget)
const panelRef = ref(null)
const headingRef = ref(null)
const tabRefs = ref({})
let returnFocusTo = null

const data = computed(() => reliability.targets?.[active.value] || null)
const tab = computed(() => TARGET_TABS.find(item => item.id === active.value))
const rubric = computed(() => rubrics[active.value])
const rows = computed(() => metricRows(data.value))
const facts = computed(() => measurementFacts(data.value))
const limits = computed(() => limitations(data.value, active.value))
const agreement = computed(() => agreementRows(data.value))
const showGoals = computed(() => hasGoals(active.value))
const note = computed(() => keyNote(active.value))

function selectTab(id, focus = false) {
  active.value = id
  if (focus) nextTick(() => tabRefs.value[id]?.focus())
}
function onTabKeydown(event) {
  const ids = TARGET_TABS.map(item => item.id)
  const index = ids.indexOf(active.value)
  let next = null
  if (event.key === 'ArrowRight') next = ids[(index + 1) % ids.length]
  else if (event.key === 'ArrowLeft') next = ids[(index - 1 + ids.length) % ids.length]
  else if (event.key === 'Home') next = ids[0]
  else if (event.key === 'End') next = ids[ids.length - 1]
  if (!next) return
  event.preventDefault()
  selectTab(next, true)
}

function focusables() {
  // tabindex=-1(선택되지 않은 탭, 제목)은 Tab 순서에 없으므로 뺍니다.
  return [...(panelRef.value?.querySelectorAll('button:not([disabled]), [href], [tabindex]') || [])].filter(el => el.tabIndex >= 0)
}
// Tab 순환: 브라우저가 스크롤 영역에도 포커스를 줄 수 있어, 포커스가 패널 밖으로 나가는 순간 되돌립니다.
let lastShift = false
function onKeydown(event) {
  if (!props.open) return
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
    return
  }
  if (event.key !== 'Tab') return
  lastShift = event.shiftKey
  const items = focusables()
  if (!items.length) return
  const active = document.activeElement
  if (event.shiftKey && (active === items[0] || active === headingRef.value)) {
    event.preventDefault()
    items[items.length - 1].focus()
  } else if (!event.shiftKey && active === items[items.length - 1]) {
    event.preventDefault()
    items[0].focus()
  }
}
function onFocusIn(event) {
  if (!props.open || !panelRef.value || panelRef.value.contains(event.target)) return
  const items = focusables()
  const target = lastShift ? items[items.length - 1] : items[0]
  ;(target || headingRef.value)?.focus()
}

watch(() => props.open, open => {
  if (open) {
    active.value = TARGET_TABS.some(item => item.id === props.initialTarget) ? props.initialTarget : 'resume'
    returnFocusTo = document.activeElement
    document.addEventListener('keydown', onKeydown, true)
    document.addEventListener('focusin', onFocusIn, true)
    nextTick(() => headingRef.value?.focus())
  } else {
    document.removeEventListener('keydown', onKeydown, true)
    document.removeEventListener('focusin', onFocusIn, true)
    const target = returnFocusTo
    returnFocusTo = null
    nextTick(() => target?.focus?.())
  }
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown, true)
  document.removeEventListener('focusin', onFocusIn, true)
})
</script>

<template>
  <div v-if="open" ref="panelRef" class="reliability-window" role="dialog" aria-modal="true" aria-labelledby="reliability-title">
    <div class="reliability-container">
      <header class="reliability-head">
        <button type="button" class="back" @click="emit('close')">← 돌아가기</button>
        <p class="kicker">AI 평가 안내 · 베타</p>
        <h1 id="reliability-title" ref="headingRef" tabindex="-1" class="title">평가 신뢰성과 한계</h1>
        <p class="intro">AI 평가가 무엇을 재고, 무엇을 아직 재지 못했는지 측정 결과와 함께 정리했어요.</p>
        <AppNotice v-if="demo" tone="info" class="demo-notice">
          아래 값은 데모 샘플이 아니라 실제 API로 측정한 결과예요. 데모 화면의 평가 결과는 사람이 미리 쓴 샘플이라 이 측정과는 별개예요.
        </AppNotice>
      </header>

      <div class="tabs" role="tablist" aria-label="측정 대상">
        <button
          v-for="item in TARGET_TABS"
          :key="item.id"
          :ref="el => { if (el) tabRefs[item.id] = el }"
          :id="`reliability-tab-${item.id}`"
          type="button"
          role="tab"
          :class="['tab', { 'is-active': active === item.id }]"
          :aria-selected="active === item.id ? 'true' : 'false'"
          :aria-controls="`reliability-panel-${item.id}`"
          :tabindex="active === item.id ? 0 : -1"
          @click="selectTab(item.id)"
          @keydown="onTabKeydown"
        >{{ item.label }}</button>
      </div>

      <section
        :id="`reliability-panel-${active}`"
        class="tab-panel"
        role="tabpanel"
        :aria-labelledby="`reliability-tab-${active}`"
      >
        <h2 class="panel-title">{{ tab.title }} 측정 결과</h2>
        <p class="rubric-line">{{ active === 'jobPosting' ? '평가 영향에 쓴 면접 평가 기준' : '평가 기준' }} {{ rubric.version }} · {{ rubric.status }}</p>

        <!-- 측정 결과가 아직 없을 때 -->
        <div v-if="!data" class="empty">
          <p class="empty-title">이 형식으로 측정한 결과가 아직 없어요.</p>
          <p class="empty-text">{{ note }} 측정하면 이 자리에 측정일·모델·기준 답변 수와 함께 표시돼요.</p>
          <p class="empty-text">측정 방법(backend 폴더, 서버를 켠 뒤 다른 터미널에서 · 실제 API 비용이 들어요):</p>
          <ol class="steps">
            <li v-for="step in MEASURE_STEPS[active]" :key="step"><code>{{ step }}</code></li>
          </ol>
        </div>

        <template v-else>
          <AppNotice v-if="!data.rubricMatches" tone="info" class="stale-notice">
            이 측정은 이전 평가 기준({{ data.rubricVersion }})으로 했어요. 지금 기준은 {{ data.rubricCurrentVersion }}이라 결과가 다를 수 있어요.
          </AppNotice>

          <div class="result-layout">
            <!-- 지표 표와 같은 높이: 측정일과 "사람 평가와의 일치도가 아님" -->
            <aside class="key-box" aria-labelledby="reliability-key-title">
              <h3 id="reliability-key-title" class="key-title">먼저 알아 둘 점</h3>
              <p class="key-date">측정일 <strong>{{ data.date }}</strong></p>
              <p class="key-note">{{ note }}</p>
              <dl class="facts">
                <template v-for="fact in facts.filter(item => item.label !== '측정일')" :key="fact.label">
                  <dt>{{ fact.label }}</dt>
                  <dd>{{ fact.value }}</dd>
                </template>
              </dl>
            </aside>

            <div class="table-wrap">
              <table class="metrics">
                <caption>측정 지표 ({{ data.date }} 측정)</caption>
                <thead>
                  <tr>
                    <th scope="col">지표</th>
                    <th scope="col">결과</th>
                    <th scope="col">무엇을 쟀나요</th>
                    <th v-if="showGoals" scope="col">사전 목표<span aria-hidden="true">*</span></th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in rows" :key="row.id" :data-metric="row.id">
                    <th scope="row">{{ row.label }}</th>
                    <td class="value"><strong>{{ row.value }}</strong><span v-if="row.detail" class="detail">{{ row.detail }}</span></td>
                    <td class="description">{{ row.description }}</td>
                    <td v-if="showGoals" :class="['goal', { 'is-met': row.goal.met === true, 'is-missed': row.goal.met === false }]"><span class="cell-label">사전 목표* </span>{{ row.goal.text }}</td>
                  </tr>
                </tbody>
              </table>
              <p v-if="showGoals" class="footnote"><span aria-hidden="true">* </span>{{ GOAL_NOTE }}</p>
              <p v-else class="footnote">{{ NO_GOAL_NOTE }}</p>
            </div>
          </div>

          <h3 class="section-title">사람 평가와의 일치도</h3>
          <p v-if="active === 'jobPosting'" class="text">사람 평가와의 비교는 아직 하지 않았어요.</p>
          <p v-else-if="!agreement.length" class="text">아직 측정하지 않았어요. 사람 평가 기록표(npm run eval:agreement)를 채워 같은 측정과 비교하면 이 자리에 표시돼요.</p>
          <div v-else class="table-wrap">
            <table class="metrics agreement">
              <caption>평가자 {{ data.agreement.raters }}명 · 판단 보류·빈칸은 제외 ({{ data.agreement.createdAt.slice(0, 10) }} 계산)</caption>
              <thead>
                <tr><th scope="col">비교</th><th scope="col">일치율</th><th scope="col">가중 카파</th><th scope="col">건수</th></tr>
              </thead>
              <tbody>
                <tr v-for="row in agreement" :key="row.key">
                  <th scope="row">{{ row.label }}</th><td>{{ row.agreement }}</td><td>{{ row.kappa }}</td><td>{{ row.pairs }}</td>
                </tr>
              </tbody>
            </table>
            <p class="footnote">가중 카파는 우연히 맞을 만큼을 뺀 일치 정도예요. 1이면 완전 일치, 0이면 우연 수준이에요.</p>
          </div>
        </template>

        <h3 class="section-title">이 결과로 알 수 없는 것</h3>
        <ul class="limits">
          <li v-for="item in limits" :key="item">{{ item }}</li>
        </ul>

        <p class="source-note">이 화면의 값은 측정 요약 파일에서 스크립트(npm run eval:publish)로 옮긴 것이에요. 손으로 적은 값이 아니에요.</p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.reliability-window {
  position: fixed;
  inset: 0;
  z-index: 9999;
  overflow-x: hidden;
  overflow-y: auto;
  background: var(--color-bg);
  color: var(--color-text);
}
.reliability-container { width: min(1040px, calc(100% - var(--space-12))); margin: 0 auto; padding: var(--space-8) 0 var(--space-16); }
.back {
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-size: var(--fs-sm);
  font-weight: var(--fw-bold);
  cursor: pointer;
}
.back:hover { border-color: var(--color-border-strong); }
.back:focus-visible, .tab:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.kicker { margin: var(--space-5) 0 0; color: var(--color-brand-hover); font-size: var(--fs-sm); font-weight: var(--fw-bold); }
.title { margin: var(--space-1) 0 0; font-size: var(--fs-4xl); letter-spacing: -.5px; }
.title:focus { outline: none; }
.intro { margin: var(--space-2) 0 0; color: var(--color-text-secondary); font-size: var(--fs-base); line-height: 1.7; word-break: keep-all; }
.demo-notice { margin-top: var(--space-3); }
.tabs { display: flex; gap: var(--space-2); margin-top: var(--space-6); border-bottom: 1px solid var(--color-border); }
.tab {
  margin-bottom: -1px;
  padding: var(--space-2) var(--space-4);
  border: 1px solid transparent;
  border-bottom: 2px solid transparent;
  border-radius: var(--radius-md) var(--radius-md) 0 0;
  background: none;
  color: var(--color-text-secondary);
  font: inherit;
  font-size: var(--fs-base);
  font-weight: var(--fw-bold);
  cursor: pointer;
}
.tab.is-active { border-bottom-color: var(--color-brand); color: var(--color-text); }
.tab-panel { padding-top: var(--space-5); }
.panel-title { margin: 0; font-size: var(--fs-2xl); letter-spacing: -.5px; }
.rubric-line { margin: var(--space-1) 0 0; color: var(--color-text-secondary); font-size: var(--fs-sm); }
.stale-notice { margin-top: var(--space-3); }
.empty { margin-top: var(--space-4); padding: var(--space-5); border: 1px dashed var(--color-border-strong); border-radius: var(--radius-lg); background: var(--color-surface); }
.empty-title { margin: 0; font-size: var(--fs-lg); font-weight: var(--fw-bold); }
.empty-text { margin: var(--space-2) 0 0; color: var(--color-text-secondary); font-size: var(--fs-md); line-height: 1.7; word-break: keep-all; }
.steps { margin: var(--space-2) 0 0; padding-left: var(--space-5); color: var(--color-text-secondary); font-size: var(--fs-md); line-height: 1.9; }
.steps code { overflow-wrap: anywhere; }
.result-layout { display: grid; gap: var(--space-4); margin-top: var(--space-4); }
@media (min-width: 1024px) {
  .result-layout { grid-template-columns: minmax(0, 1fr) minmax(0, 2.2fr); align-items: start; }
}
.key-box { padding: var(--space-4); border: 1px solid var(--color-border-strong); border-radius: var(--radius-lg); background: var(--color-surface); }
.key-title { margin: 0; font-size: var(--fs-base); }
.key-date { margin: var(--space-2) 0 0; color: var(--color-text-secondary); font-size: var(--fs-md); }
.key-date strong { color: var(--color-text); font-size: var(--fs-xl); }
.key-note { margin: var(--space-2) 0 0; padding: var(--space-2) var(--space-3); border-radius: var(--radius-md); background: var(--color-brand-subtle); color: var(--color-text); font-size: var(--fs-md); font-weight: var(--fw-bold); line-height: 1.7; word-break: keep-all; }
.facts { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-1) var(--space-3); margin: var(--space-3) 0 0; font-size: var(--fs-sm); line-height: 1.6; }
.facts dt { color: var(--color-text-secondary); font-weight: var(--fw-bold); white-space: nowrap; }
.facts dd { margin: 0; color: var(--color-text); word-break: keep-all; overflow-wrap: anywhere; }
.table-wrap { min-width: 0; overflow-x: auto; }
.metrics { width: 100%; border-collapse: collapse; background: var(--color-surface); font-size: var(--fs-md); }
.metrics caption { padding-bottom: var(--space-2); color: var(--color-text-secondary); font-size: var(--fs-sm); font-weight: var(--fw-bold); text-align: left; }
.metrics th, .metrics td { padding: var(--space-3); border: 1px solid var(--color-border); text-align: left; vertical-align: top; line-height: 1.6; word-break: keep-all; }
.metrics thead th { background: var(--color-surface-muted); color: var(--color-text-secondary); font-size: var(--fs-sm); white-space: nowrap; }
.metrics tbody th { white-space: nowrap; }
.metrics .value strong { display: block; font-size: var(--fs-lg); }
.metrics .detail { display: block; color: var(--color-text-secondary); font-size: var(--fs-sm); }
.metrics .description { color: var(--color-text-secondary); font-size: var(--fs-sm); }
.metrics .goal { color: var(--color-text-secondary); font-size: var(--fs-sm); white-space: nowrap; }
.metrics .goal.is-met { color: var(--color-success); font-weight: var(--fw-bold); }
.metrics .goal.is-missed { color: var(--color-error); font-weight: var(--fw-bold); }
.cell-label { display: none; }
.footnote { margin: var(--space-2) 0 0; color: var(--color-text-secondary); font-size: var(--fs-sm); word-break: keep-all; }
.section-title { margin: var(--space-6) 0 var(--space-2); font-size: var(--fs-lg); }
.text { margin: 0; color: var(--color-text-secondary); font-size: var(--fs-md); line-height: 1.7; word-break: keep-all; }
.limits { display: grid; gap: var(--space-1); margin: 0; padding-left: var(--space-5); color: var(--color-text-secondary); font-size: var(--fs-md); line-height: 1.7; word-break: keep-all; }
.source-note { margin: var(--space-6) 0 0; color: var(--color-text-secondary); font-size: var(--fs-sm); }
@media (max-width: 600px) {
  .reliability-container { width: calc(100% - var(--space-8)); padding-top: var(--space-5); }
  .title { font-size: var(--fs-3xl); }
  .metrics th, .metrics td { padding: var(--space-2); }
  .metrics thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .metrics, .metrics tbody, .metrics tr, .metrics th, .metrics td { display: block; width: 100%; }
  .metrics tr { margin-bottom: var(--space-3); border: 1px solid var(--color-border); border-radius: var(--radius-md); }
  .metrics th, .metrics td { border: 0; }
  .metrics tbody th { background: var(--color-surface-muted); }
  .metrics .goal, .metrics tbody th { white-space: normal; }
  .metrics caption { display: block; }
  .cell-label { display: inline; color: var(--color-text-secondary); font-weight: var(--fw-bold); }
}
</style>
