<script setup>
// 안내 대화상자: 제목 + 내용 + 닫기
// 포커스 처리는 AppConfirmDialog·RubricGuideDialog와 같습니다.
// (열면 닫기 버튼으로, Tab은 창 안에서 순환, Esc·바깥 클릭으로 닫힘, 닫으면 원래 위치로)
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import AppButton from './AppButton.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, required: true },
  id: { type: String, required: true }
})
const emit = defineEmits(['close'])

const dialogRef = ref(null)
const closeRef = ref(null)
let returnFocusTo = null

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
  <div v-if="open" class="info-backdrop" @click.self="emit('close')">
    <div ref="dialogRef" class="info-dialog" role="dialog" aria-modal="true" :aria-labelledby="`${id}-title`">
      <div class="info-head">
        <h2 :id="`${id}-title`" class="info-title">{{ title }}</h2>
        <AppButton ref="closeRef" variant="secondary" size="sm" @click="emit('close')">닫기</AppButton>
      </div>
      <div class="info-body" tabindex="0" :aria-label="`${title} 내용`">
        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped>
.info-backdrop {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: grid;
  place-items: center;
  padding: var(--space-5);
  background: rgba(0, 0, 0, .65);
}
.info-dialog {
  display: flex;
  flex-direction: column;
  width: min(720px, 100%);
  max-height: min(86vh, 900px);
  border-radius: var(--radius-xl);
  background: var(--color-surface);
  color: var(--color-text);
  box-shadow: var(--shadow-lg);
}
.info-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-5) var(--space-6);
  border-bottom: 1px solid var(--color-border);
}
.info-title { margin: 0; font-size: var(--fs-xl); }
.info-body { padding: var(--space-4) var(--space-6) var(--space-6); overflow-y: auto; }
.info-body:focus-visible { outline: none; box-shadow: inset var(--focus-ring); }
@media (max-width: 600px) {
  .info-head { padding: var(--space-4); }
  .info-body { padding: var(--space-3) var(--space-4) var(--space-5); }
}
</style>
