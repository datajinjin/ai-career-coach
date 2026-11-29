<script setup>
// 결과 화면의 "샘플 결과" 표시 (데모 모드에서만 사용)
import { computed, onMounted, ref } from 'vue'

const source = ref('')
onMounted(async () => {
  const { loadDemoScenario, demoSourceLabel } = await import(/* webpackChunkName: "demo" */ '../../demo/demoData.js')
  source.value = demoSourceLabel(await loadDemoScenario())
})
const text = computed(() => source.value || '데모 샘플 결과예요.')
</script>

<template>
  <p class="demo-tag">
    <span class="demo-tag-chip">샘플 결과</span>
    <span class="demo-tag-text">{{ text }}</span>
  </p>
</template>

<style scoped>
.demo-tag {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-1) var(--space-2);
  margin: var(--space-2) 0 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-xs);
  line-height: 1.6;
  word-break: keep-all;
}
.demo-tag-chip {
  flex: 0 0 auto;
  padding: 1px var(--space-2);
  border: 1px solid var(--color-brand-border);
  border-radius: var(--radius-pill);
  background: var(--color-brand-subtle);
  color: var(--color-brand);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-bold);
}
</style>
