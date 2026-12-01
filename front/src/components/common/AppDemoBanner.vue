<script setup>
// 데모 모드 안내 배너 (데모 모드에서만 표시, 닫을 수 없음)
// - steps: [{ id, label }] 진행 단계, current: 현재 단계 id
// - navigable: 단계를 눌러 이동할 수 있는지 (면접실 안에서는 글자로만 표시)
// - 종료 버튼: 데모 공간을 비우고 데모 없이 다시 엽니다 (데모 전용 빌드에서는 처음부터 다시)
import AppButton from './AppButton.vue'
import { endDemoSession, isDemoBuild } from '../../demo/demoMode.js'

const props = defineProps({
  current: { type: String, default: '' },
  navigable: { type: Boolean, default: false },
  compact: { type: Boolean, default: false }
})
const emit = defineEmits(['navigate'])

const STEPS = [
  { id: 'analysis', label: '자소서 분석' },
  { id: 'edit', label: '첨삭' },
  { id: 'interview', label: '면접' },
  { id: 'report', label: '리포트' },
  { id: 'retry', label: '다시 답하기' }
]
const exitLabel = isDemoBuild() ? '처음부터 다시' : '데모 종료'
</script>

<template>
  <section :class="['demo-banner', { 'demo-banner--compact': props.compact }]" aria-label="데모 모드 안내">
    <div class="demo-banner-inner">
      <p class="demo-banner-text">
        <strong class="demo-badge">데모 모드</strong>
        <span>준비된 샘플 데이터로 보여 드려요. AI를 호출하지 않으며, 입력 내용은 이 브라우저 밖으로 전송되지 않아요.</span>
      </p>
      <nav class="demo-steps" aria-label="데모 진행 단계">
        <ol>
          <li v-for="(step, index) in STEPS" :key="step.id">
            <button
              v-if="props.navigable && step.id !== 'report' && step.id !== 'retry'"
              type="button"
              :class="['demo-step', { 'is-current': props.current === step.id }]"
              :aria-current="props.current === step.id ? 'step' : undefined"
              @click="emit('navigate', step.id)"
            >{{ index + 1 }} {{ step.label }}</button>
            <span
              v-else
              :class="['demo-step', 'demo-step--static', { 'is-current': props.current === step.id }]"
              :aria-current="props.current === step.id ? 'step' : undefined"
            >{{ index + 1 }} {{ step.label }}</span>
          </li>
        </ol>
      </nav>
      <AppButton variant="secondary" size="sm" class="demo-exit" @click="endDemoSession">{{ exitLabel }}</AppButton>
    </div>
  </section>
</template>

<style scoped>
.demo-banner {
  box-sizing: border-box;
  width: 100%;
  border-bottom: 1px solid var(--color-brand-border);
  background: var(--color-brand-subtle);
  color: var(--color-text);
}
.demo-banner-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-4);
  box-sizing: border-box;
  max-width: 1200px;
  margin: 0 auto;
  padding: var(--space-3) var(--space-6);
}
.demo-banner-text {
  display: flex;
  flex: 1 1 360px;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-1) var(--space-2);
  min-width: 0;
  margin: 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-xs);
  line-height: 1.6;
  word-break: keep-all;
}
.demo-badge {
  flex: 0 0 auto;
  padding: 1px var(--space-2);
  border-radius: var(--radius-pill);
  background: var(--color-brand);
  color: var(--color-text-on-dark);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-bold);
}
.demo-steps ol {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;
}
.demo-step {
  padding: 2px var(--space-2);
  border: 1px solid var(--color-brand-border);
  border-radius: var(--radius-pill);
  background: var(--color-surface);
  color: var(--color-text-secondary);
  font: inherit;
  font-size: var(--fs-2xs);
  font-weight: var(--fw-bold);
  line-height: 1.6;
  white-space: nowrap;
}
button.demo-step { cursor: pointer; }
button.demo-step:hover { border-color: var(--color-brand); color: var(--color-brand); }
button.demo-step:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.demo-step.is-current,
button.demo-step.is-current:hover { border-color: var(--color-brand); background: var(--color-brand); color: var(--color-text-on-dark); }
.demo-exit { flex: 0 0 auto; }

.demo-banner--compact .demo-banner-inner { padding: var(--space-2) var(--space-4); }

@media (max-width: 600px) {
  .demo-banner-inner { padding: var(--space-3) var(--space-4); }
  .demo-banner-text { flex-basis: 100%; }
}
</style>
