<script setup>
// 공통 확인 창
// - 열리면 기본 버튼으로 포커스 이동, Tab은 창 안에서만 순환
// - Esc·바깥 클릭·"취소" 성격의 기본 버튼은 cancel, 보조 버튼은 confirm
// - 닫히면 열기 직전에 포커스가 있던 요소로 포커스를 돌려줍니다.
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import AppButton from './AppButton.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  // 기본(파랑) 버튼: 머무르기 같은 안전한 행동
  primaryLabel: { type: String, required: true },
  // 보조 버튼: 실제로 이동·변경하는 행동
  secondaryLabel: { type: String, required: true },
  idPrefix: { type: String, default: 'confirm-dialog' }
})
const emit = defineEmits(['cancel', 'confirm'])

const dialogRef = ref(null)
const primaryRef = ref(null)
let returnFocusTo = null

function focusables() {
  return [...(dialogRef.value?.querySelectorAll('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') || [])]
}

function onKeydown(event) {
  if (!props.open) return
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('cancel')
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
    nextTick(() => primaryRef.value?.$el?.focus?.())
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
  <div v-if="props.open" class="dialog-backdrop" @click.self="emit('cancel')">
    <div
      ref="dialogRef"
      class="dialog"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="`${props.idPrefix}-title`"
      :aria-describedby="props.description ? `${props.idPrefix}-description` : undefined"
    >
      <h2 :id="`${props.idPrefix}-title`" class="dialog-title">{{ props.title }}</h2>
      <p v-if="props.description" :id="`${props.idPrefix}-description`" class="dialog-description">{{ props.description }}</p>
      <div class="dialog-actions">
        <AppButton ref="primaryRef" size="lg" @click="emit('cancel')">{{ props.primaryLabel }}</AppButton>
        <AppButton variant="secondary" size="lg" @click="emit('confirm')">{{ props.secondaryLabel }}</AppButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dialog-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: grid;
  place-items: center;
  padding: var(--space-5);
  background: rgba(0, 0, 0, .65);
}
.dialog {
  width: min(440px, 100%);
  padding: var(--space-8) var(--space-6) var(--space-6);
  border-radius: var(--radius-xl);
  background: var(--color-surface);
  color: var(--color-text);
  box-shadow: var(--shadow-lg);
}
.dialog-title {
  margin: 0;
  font-size: var(--fs-xl);
  line-height: 1.5;
  word-break: keep-all;
}
.dialog-description {
  margin: var(--space-3) 0 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-md);
  line-height: 1.8;
  word-break: keep-all;
}
.dialog-actions {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-top: var(--space-6);
}
.dialog-actions > * { width: 100%; }
</style>
