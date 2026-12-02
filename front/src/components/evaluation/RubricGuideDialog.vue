<script setup>
// 평가 기준 보기 대화상자: 루브릭 전문 · 단계(문항 유형)별 적용 · 점수 공식 · 한계 · 참고 자료
// 면접 루브릭(stageGroups)과 자기소개서 루브릭(questionTypes, 기준별 설계 근거)을 모두 보여 줍니다.
// 포커스 처리는 AppConfirmDialog와 같습니다. (열면 닫기 버튼으로, Tab은 창 안에서 순환, Esc·바깥 클릭으로 닫힘, 닫으면 원래 위치로)
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import AppButton from '../common/AppButton.vue'
import { LEVEL_CLASS } from './levelStyle.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  rubric: { type: Object, required: true },
  title: { type: String, default: '평가 기준' }
})
const emit = defineEmits(['close', 'reliability'])

const dialogRef = ref(null)
const closeRef = ref(null)
let returnFocusTo = null

const criterionName = id => props.rubric.criteria.find(item => item.id === id)?.name || id
const JUDGED = ['좋음', '보통', '보완 필요']
const isResume = computed(() => Array.isArray(props.rubric.questionTypes))
const formulaLines = computed(() => ['question', 'total', 'excluded', 'lowConfidence'].map(key => props.rubric.scoreFormula?.[key]).filter(Boolean))

function focusables() {
  return [...(dialogRef.value?.querySelectorAll('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])') || [])]
}

function onKeydown(event) {
  if (!props.open) return
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
    return
  }
  if (event.key !== 'Tab') return
  const items = focusables()
  if (!items.length) return
  const first = items[0]
  const last = items[items.length - 1]
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  } else if (!dialogRef.value.contains(document.activeElement)) {
    event.preventDefault()
    first.focus()
  }
}

watch(() => props.open, open => {
  if (open) {
    returnFocusTo = document.activeElement
    document.addEventListener('keydown', onKeydown, true)
    nextTick(() => closeRef.value?.$el?.focus?.())
  } else {
    document.removeEventListener('keydown', onKeydown, true)
    const target = returnFocusTo
    returnFocusTo = null
    nextTick(() => target?.focus?.())
  }
})

onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown, true))
</script>

<template>
  <div v-if="open" class="guide-backdrop" @click.self="emit('close')">
    <div
      ref="dialogRef"
      class="guide"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rubric-guide-title"
      aria-describedby="rubric-guide-status"
    >
      <div class="guide-head">
        <h2 id="rubric-guide-title" class="guide-title">{{ title }}</h2>
        <AppButton ref="closeRef" variant="secondary" size="sm" @click="emit('close')">닫기</AppButton>
      </div>
      <div class="guide-body" tabindex="0" aria-label="평가 기준 내용">
        <p id="rubric-guide-status" class="status">
          <strong>{{ rubric.status }}</strong> · 버전 {{ rubric.version }} ({{ rubric.updatedAt }})
        </p>
        <p class="text">{{ rubric.purpose }}</p>

        <h3 class="section-title">기준과 수준별 행동 기준</h3>
        <div v-for="criterion in rubric.criteria" :key="criterion.id" class="criterion">
          <p class="criterion-title"><strong>{{ criterion.name }}</strong> — {{ criterion.description }}</p>
          <ul class="anchor-list">
            <li v-for="level in JUDGED" :key="level">
              <span :class="['level-chip', LEVEL_CLASS[level]]">{{ level }}</span>
              <span>{{ criterion.anchors[level] }}</span>
            </li>
          </ul>
          <p v-if="criterion.rationale" class="rationale"><span class="rationale-label">설계 근거</span>{{ criterion.rationale }}</p>
        </div>
        <ul class="plain-list">
          <li v-for="level in rubric.levels.filter(item => item.points === null)" :key="level.label">
            <span :class="['level-chip', LEVEL_CLASS[level.label]]">{{ level.label }}</span> {{ level.description }}
          </li>
        </ul>

        <template v-if="isResume">
          <h3 class="section-title">문항 유형별 적용 기준</h3>
          <p class="text">{{ rubric.questionTypeRule }}</p>
          <ul class="plain-list">
            <li v-for="type in [...rubric.questionTypes, rubric.defaultQuestionType]" :key="type.id">
              <strong>{{ type.name }}</strong>:
              {{ type.criteria.map(criterionName).join(', ') }}<template v-if="type.starApplies"> (+ STAR 점검)</template><template v-if="type.note"> — {{ type.note }}</template>
            </li>
          </ul>
        </template>

        <h3 v-if="rubric.stageGroups" class="section-title">질문 단계별 적용 기준</h3>
        <ul v-if="rubric.stageGroups" class="plain-list">
          <li v-for="group in rubric.stageGroups" :key="group.id">
            <strong>{{ group.name }}</strong>:
            {{ group.excluded ? '평가 제외' : group.criteria.map(criterionName).join(', ') }}<template v-if="group.starApplies"> (+ STAR 점검)</template><template v-if="group.note"> — {{ group.note }}</template>
          </li>
        </ul>

        <h3 class="section-title">{{ isResume ? '점수 계산' : '총점 계산' }}</h3>
        <ul class="plain-list">
          <li v-for="line in formulaLines" :key="line">{{ line }}</li>
          <li>{{ isResume ? '점수는' : '총점은' }} AI가 매기지 않고, 기준별 판정에서 이 공식으로 계산해요.</li>
        </ul>

        <h3 class="section-title">근거 표시</h3>
        <ul class="plain-list">
          <li>모든 판정에는 내 답변에서 그대로 옮긴 문장이 근거로 붙어요. 서버가 원문과 대조해 답변에 없는 인용은 버려요.</li>
          <li>근거를 확인할 수 없는 판정은 억지로 내리지 않고 '판단 보류'로 표시해요.</li>
          <li v-if="isResume">자기소개서는 문장 단위로 나눠, AI가 가리킨 문장 안에서 인용을 찾아요. 같은 구절이 여러 번 나와 위치를 정할 수 없으면 근거로 인정하지 않아요.</li>
        </ul>

        <h3 class="section-title">한계</h3>
        <ul class="plain-list">
          <li v-for="item in rubric.limitations" :key="item">{{ item }}</li>
        </ul>

        <h3 class="section-title">설계 원리와 참고 자료</h3>
        <p v-if="isResume" class="text">문항이 묻는 것에 답하는지, 주장을 확인할 수 있는 사실로 뒷받침하는지처럼 글을 읽는 사람이 확인하는 내용을 기준으로 이 서비스가 정했어요. 기준마다 설계 근거를 위에 적었어요.</p>
        <p v-else class="text">같은 기준으로 행동 근거를 평가하는 구조화 면접 방식과, 경험을 상황·과제·행동·결과로 정리하는 STAR 방식을 바탕으로 만들었어요.</p>
        <ul v-if="rubric.sources.length" class="plain-list">
          <li v-for="source in rubric.sources" :key="source.url">
            <a :href="source.url" target="_blank" rel="noopener noreferrer">{{ source.title }}</a><template v-if="source.usedFor"> — {{ source.usedFor }}</template>
          </li>
        </ul>
        <p v-else class="text muted">확인된 참고 자료 링크가 아직 없어요.</p>

        <h3 class="section-title">측정 결과와 한계</h3>
        <p class="text">이 기준으로 한 AI 평가가 얼마나 일관적인지 측정한 결과와, 그 측정으로 알 수 없는 것을 따로 정리했어요.</p>
        <p class="text"><button type="button" class="link-button" aria-haspopup="dialog" @click="emit('reliability')">측정 결과와 한계 보기</button></p>
      </div>
    </div>
  </div>
</template>

<style scoped src="../../styles/evaluation.css"></style>
<style scoped>
.guide-backdrop {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: grid;
  place-items: center;
  padding: var(--space-5);
  background: rgba(0, 0, 0, .65);
}
.guide {
  display: flex;
  flex-direction: column;
  width: min(720px, 100%);
  max-height: min(86vh, 900px);
  border-radius: var(--radius-xl);
  background: var(--color-surface);
  color: var(--color-text);
  box-shadow: var(--shadow-lg);
}
.guide-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-5) var(--space-6);
  border-bottom: 1px solid var(--color-border);
}
.guide-title { margin: 0; font-size: var(--fs-xl); }
.guide-body { padding: var(--space-4) var(--space-6) var(--space-6); overflow-y: auto; }
.guide-body:focus-visible { outline: none; box-shadow: inset var(--focus-ring); }
.status { margin: 0; color: var(--color-text-secondary); font-size: var(--fs-sm); }
.text { margin: var(--space-2) 0 0; color: var(--color-text-secondary); font-size: var(--fs-md); line-height: 1.8; word-break: keep-all; }
.text.muted { color: var(--color-text-muted); }
.section-title { margin: var(--space-5) 0 var(--space-2); font-size: var(--fs-base); }
.criterion + .criterion { margin-top: var(--space-3); }
.criterion-title { margin: 0; font-size: var(--fs-md); line-height: 1.7; word-break: keep-all; }
.anchor-list, .plain-list { display: grid; gap: var(--space-1); margin: var(--space-1) 0 0; padding: 0; list-style: none; }
.anchor-list li, .plain-list li {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-1) var(--space-2);
  color: var(--color-text-secondary);
  font-size: var(--fs-md);
  line-height: 1.7;
  word-break: keep-all;
}
.plain-list li { display: block; }
.plain-list a { color: var(--color-brand); font-weight: var(--fw-bold); }
.rationale { margin: var(--space-1) 0 0; color: var(--color-text-secondary); font-size: var(--fs-sm); line-height: 1.7; word-break: keep-all; }
.rationale-label { margin-right: var(--space-2); color: var(--color-text); font-weight: var(--fw-bold); }
@media (max-width: 600px) {
  .guide-head { padding: var(--space-4); }
  .guide-body { padding: var(--space-3) var(--space-4) var(--space-5); }
}
</style>
