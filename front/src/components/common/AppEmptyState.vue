<script setup>
// 빈 상태·오류 상태 표시: 제목, 설명, 버튼 자리
const props = defineProps({
  title: { type: String, required: true },
  description: { type: String, default: '' },
  tone: { type: String, default: 'neutral', validator: v => ['neutral', 'error'].includes(v) },
  onDark: { type: Boolean, default: false }
})
</script>

<template>
  <div
    :class="['app-empty', `app-empty--${props.tone}`, { 'app-empty--on-dark': props.onDark }]"
    :role="props.tone === 'error' ? 'alert' : 'status'"
  >
    <strong class="app-empty__title">{{ props.title }}</strong>
    <p v-if="props.description || $slots.default" class="app-empty__description">
      <slot>{{ props.description }}</slot>
    </p>
    <div v-if="$slots.actions" class="app-empty__actions"><slot name="actions" /></div>
  </div>
</template>

<style scoped>
.app-empty {
  padding: var(--space-8) var(--space-6);
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-lg);
  background: var(--color-surface-muted);
  text-align: center;
}
.app-empty--error { border-style: solid; border-color: var(--color-error-border); background: var(--color-error-subtle); }
.app-empty__title { display: block; color: var(--color-text); font-size: var(--fs-base); font-weight: var(--fw-bold); }
.app-empty--error .app-empty__title { color: var(--color-error); }
.app-empty__description { margin: var(--space-2) 0 0; color: var(--color-text-muted); font-size: var(--fs-sm); line-height: 1.8; }
.app-empty__actions { display: flex; justify-content: center; gap: var(--space-2); margin-top: var(--space-4); }
.app-empty--on-dark { background: var(--color-surface-dark-raised); border-color: var(--color-border-dark); }
.app-empty--on-dark .app-empty__title { color: var(--color-text-on-dark); }
.app-empty--on-dark .app-empty__description { color: var(--color-text-on-dark-muted); }
</style>
