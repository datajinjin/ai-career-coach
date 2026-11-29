<script setup>
// 공통 카드: 기본(흰 바탕) · muted(옅은 회색) · dark(어두운 바탕)
const props = defineProps({
  as: { type: String, default: 'section' },
  variant: { type: String, default: 'default', validator: v => ['default', 'muted', 'dark'].includes(v) },
  padding: { type: String, default: 'md', validator: v => ['none', 'md', 'lg'].includes(v) }
})
</script>

<template>
  <component :is="props.as" :class="['app-card', `app-card--${props.variant}`, `app-card--pad-${props.padding}`]">
    <slot />
  </component>
</template>

<style scoped>
.app-card { min-width: 0; border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-surface); box-shadow: var(--shadow-sm); }
.app-card--muted { background: var(--color-surface-muted); box-shadow: none; }
.app-card--dark { background: var(--color-surface-dark); border-color: var(--color-surface-dark); color: var(--color-text-on-dark); box-shadow: none; }
.app-card--pad-md { padding: var(--space-6) var(--space-8); }
.app-card--pad-lg { padding: var(--space-8); }
@media (max-width: 580px) {
  .app-card--pad-md, .app-card--pad-lg { padding: var(--space-5); }
}
</style>
