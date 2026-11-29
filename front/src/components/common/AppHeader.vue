<script setup>
// 공통 상단 헤더: 로고와 선택형 "← 홈" 버튼
const props = defineProps({
  showHome: { type: Boolean, default: false },
  homeLabel: { type: String, default: '← 홈' },
  // 로고를 버튼으로 쓸 때(면접 설정 화면) 사용합니다.
  brandClickable: { type: Boolean, default: false },
  brandAriaLabel: { type: String, default: 'AI Career Coach' }
})
const emit = defineEmits(['home', 'brand'])
</script>

<template>
  <header class="app-header">
    <component
      :is="props.brandClickable ? 'button' : 'strong'"
      :type="props.brandClickable ? 'button' : undefined"
      class="app-header__brand"
      :aria-label="props.brandAriaLabel"
      @click="props.brandClickable && emit('brand')"
    >
      <span>AI</span><span class="app-header__accent">CAREER</span><span>COACH</span>
    </component>
    <div class="app-header__actions">
      <slot />
      <button v-if="props.showHome" type="button" class="app-header__home" @click="emit('home')">
        {{ props.homeLabel }}
      </button>
    </div>
  </header>
</template>

<style scoped>
.app-header {
  min-height: 76px;
  padding: 0 clamp(var(--space-5), 5vw, 80px);
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
}
.app-header__brand {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-text);
  font-size: var(--fs-fluid-logo);
  font-weight: var(--fw-extrabold);
  letter-spacing: -.5px;
  white-space: nowrap;
}
button.app-header__brand { cursor: pointer; border-radius: var(--radius-sm); }
button.app-header__brand:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.app-header__accent { color: var(--color-brand); }
.app-header__actions { display: flex; align-items: center; gap: var(--space-2); }
.app-header__home {
  padding: 10px var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  color: var(--color-text);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  cursor: pointer;
}
.app-header__home:hover { border-color: var(--color-border-emphasis); }
.app-header__home:focus-visible { outline: none; box-shadow: var(--focus-ring); }
@media (max-width: 600px) {
  .app-header { min-height: 64px; padding: 0 var(--space-4); }
  .app-header__brand { gap: 4px; font-size: var(--fs-lg); }
  .app-header__home { padding: var(--space-2) var(--space-3); font-size: var(--fs-xs); }
}
</style>
