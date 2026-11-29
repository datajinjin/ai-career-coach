<template>
  <footer class="app-footer">
    <span>AI CAREER COACH</span>
    <span>취업 준비를 위한 AI 연습 서비스</span>
  </footer>
</template>

<style scoped>
.app-footer {
  padding: var(--space-6) clamp(var(--space-5), 5vw, 80px);
  border-top: 1px solid var(--color-border);
  background: var(--color-surface);
  display: flex;
  justify-content: space-between;
  gap: var(--space-4);
  color: var(--color-text-muted);
  font-size: var(--fs-xs);
}
@media (max-width: 600px) {
  .app-footer { flex-direction: column; gap: var(--space-1); padding: var(--space-5) var(--space-4); }
}
</style>
