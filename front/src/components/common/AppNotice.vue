<script setup>
// 한 줄 안내: info · success · error (오류는 화면 낭독기에 바로 알립니다)
const props = defineProps({
  tone: { type: String, default: 'info', validator: v => ['info', 'success', 'error'].includes(v) }
})
</script>

<template>
  <p :class="['app-notice', `app-notice--${props.tone}`]" :role="props.tone === 'error' ? 'alert' : 'status'">
    <slot />
  </p>
</template>

<style scoped>
.app-notice { margin: 0; font-size: var(--fs-xs); font-weight: var(--fw-bold); line-height: 1.7; }
.app-notice--info { color: var(--color-text-secondary); }
.app-notice--success { color: var(--color-success); }
.app-notice--error { color: var(--color-error); }
</style>
