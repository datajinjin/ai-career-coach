<script setup>
// 공통 버튼: 기본(primary) · 보조(secondary) · 위험(danger)
// 어두운 배경 위에서는 on-dark를 켜면 보조 버튼이 투명 배경으로 바뀝니다.
const props = defineProps({
  variant: { type: String, default: 'primary', validator: v => ['primary', 'secondary', 'danger'].includes(v) },
  size: { type: String, default: 'md', validator: v => ['sm', 'md', 'lg'].includes(v) },
  type: { type: String, default: 'button' },
  block: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
  // 'center' 또는 'between'(글자 왼쪽, 아이콘 오른쪽)
  justify: { type: String, default: 'center' },
  onDark: { type: Boolean, default: false }
})
</script>

<template>
  <button
    :type="props.type"
    :class="[
      'app-button',
      `app-button--${props.variant}`,
      `app-button--${props.size}`,
      `app-button--${props.justify}`,
      { 'app-button--block': props.block, 'app-button--on-dark': props.onDark, 'is-loading': props.loading }
    ]"
    :disabled="props.disabled || props.loading"
    :aria-busy="props.loading ? 'true' : undefined"
  >
    <span class="app-button__label"><slot /></span>
    <span v-if="props.loading" class="app-button__spinner" aria-hidden="true"></span>
    <span v-else-if="$slots.trailing" class="app-button__trailing" aria-hidden="true"><slot name="trailing" /></span>
  </button>
</template>

<style scoped>
.app-button {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  font-weight: var(--fw-bold);
  line-height: 1.3;
  text-align: left;
  cursor: pointer;
  transition: background-color .15s ease, border-color .15s ease, color .15s ease;
}
.app-button--center { justify-content: center; text-align: center; }
.app-button--between { justify-content: space-between; }
.app-button--block { display: flex; width: 100%; }

.app-button--sm { padding: var(--space-2) var(--space-3); font-size: var(--fs-sm); }
.app-button--md { padding: var(--space-3) var(--space-4); font-size: var(--fs-sm); }
.app-button--lg { padding: var(--space-4) var(--space-5); font-size: var(--fs-base); }

.app-button--primary { background: var(--color-brand); border-color: var(--color-brand); color: var(--color-text-on-dark); }
.app-button--primary:hover:not(:disabled) { background: var(--color-brand-hover); border-color: var(--color-brand-hover); }

.app-button--secondary { background: var(--color-surface); border-color: var(--color-border-strong); color: var(--color-text); }
.app-button--secondary:hover:not(:disabled) { border-color: var(--color-border-emphasis); }
.app-button--secondary.app-button--on-dark { background: transparent; border-color: var(--color-border-dark); color: var(--color-text-on-dark); }
.app-button--secondary.app-button--on-dark:hover:not(:disabled) { border-color: var(--color-text-on-dark-muted); }

.app-button--danger { background: var(--color-surface); border-color: var(--color-border-strong); color: var(--color-error); }
.app-button--danger:hover:not(:disabled) { background: var(--color-error-subtle); border-color: var(--color-error-border); }

.app-button:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.app-button:disabled { cursor: not-allowed; opacity: .55; }
.app-button.is-loading { cursor: progress; opacity: .8; }

.app-button__label { min-width: 0; }
.app-button__trailing { flex-shrink: 0; }
.app-button__spinner {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: var(--radius-circle);
  animation: app-button-spin .8s linear infinite;
}
@keyframes app-button-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .app-button__spinner { animation-duration: 2s; } }
</style>
