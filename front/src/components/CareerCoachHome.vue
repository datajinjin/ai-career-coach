<script setup>
import { ref } from 'vue'
import AppHeader from './common/AppHeader.vue'
import AppFooter from './common/AppFooter.vue'
import AppCard from './common/AppCard.vue'
import AppButton from './common/AppButton.vue'
import { isDemoMode, startDemoSession } from '../demo/demoMode.js'

// 기존 App.vue와 연동되는 props / 이벤트 이름을 그대로 유지합니다.
defineProps({
  resumeReady: { type: Boolean, default: false }
})
const emit = defineEmits(['open-interview', 'open-resume', 'open-resume-edit'])

const servicesSection = ref(null)

// 데모 모드에서는 샘플 체험 시작 버튼을, 일반 모드에서는 데모 진입 링크를 보여 줍니다.
const demo = isDemoMode()

// 아래 화살표를 클릭하면 서비스 선택 영역으로 이동합니다.
// 마우스 휠 / 터치 스크롤은 브라우저 기본 동작 그대로 사용할 수 있습니다.
function scrollToServices() {
  if (!servicesSection.value) return
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
  servicesSection.value.scrollIntoView({
    behavior: reducedMotion ? 'auto' : 'smooth',
    block: 'start'
  })
}
</script>

<template>
  <div class="coach-home">
    <AppHeader />

    <main class="content">
      <!-- 1. 히어로: 제목 → 설명 → 행동 유도 버튼 -->
      <section class="hero" aria-labelledby="coach-hero-title">
        <div class="hero-copy">
          <h1 id="coach-hero-title">
            자기소개서부터 실전 면접까지<br />하나의 흐름으로
          </h1>
          <p class="hero-lead">
            나의 경험을 정리하고 자기소개서를 완성한 뒤 실제 면접처럼 연습해 보세요
          </p>
          <div v-if="demo" class="hero-actions">
            <AppButton size="lg" @click="emit('open-resume')">
              샘플로 체험 시작
              <template #trailing>↗</template>
            </AppButton>
            <AppButton variant="secondary" size="lg" @click="emit('open-interview')">
              면접부터 보기
              <template #trailing>↗</template>
            </AppButton>
          </div>
          <div v-else class="hero-actions">
            <AppButton size="lg" :disabled="!resumeReady" @click="emit('open-resume')">
              {{ resumeReady ? '자기소개서 분석하기' : '준비 중이에요' }}
              <template #trailing>↗</template>
            </AppButton>
            <AppButton variant="secondary" size="lg" @click="emit('open-interview')">
              AI 면접 연습하기
              <template #trailing>↗</template>
            </AppButton>
          </div>
          <p v-if="demo" class="demo-entry">
            가상의 지원자 A가 데이터 분석 신입에 지원하는 과정을 샘플로 따라가요. 약 5분 걸려요.
          </p>
          <p v-else class="demo-entry">
            API 키·카메라·마이크 없이 둘러보고 싶다면
            <button type="button" class="demo-link" @click="startDemoSession">샘플로 체험하기</button>
          </p>
        </div>

        <button type="button" class="scroll-cue" @click="scrollToServices">
          서비스 둘러보기
          <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M8 2v11M3.5 8.5 8 13l4.5-4.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </section>

      <!-- 2. 서비스 선택 카드와 진행 단계 -->
      <section ref="servicesSection" class="services" aria-label="AI 취업 코치 서비스 선택">
        <div class="services-inner">
          <div class="service-grid">
            <AppCard as="article" padding="none" class="service-card">
              <div class="icon-box" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <path d="M14 2v6h6M8 13h8M8 17h5" />
                </svg>
              </div>
              <h2>자기소개서 코칭</h2>
              <p class="description">
                기업·직무에 맞춰 자기소개서를 분석하고 첨삭해 드려요.
              </p>
              <ul class="feature-list">
                <li>문항 의도 및 직무 적합성 분석</li>
                <li>추상적·반복적 표현 개선</li>
                <li>실제 경험을 살리는 첨삭</li>
              </ul>
              <div class="card-actions">
                <AppButton
                  variant="secondary"
                  size="lg"
                  block
                  justify="between"
                  :disabled="!resumeReady"
                  @click="emit('open-resume')"
                >
                  {{ resumeReady ? '자기소개서 분석' : '준비 중이에요' }}
                  <template #trailing>↗</template>
                </AppButton>
                <AppButton
                  variant="secondary"
                  size="lg"
                  block
                  justify="between"
                  :disabled="!resumeReady"
                  @click="emit('open-resume-edit')"
                >
                  {{ resumeReady ? 'AI 첨삭 받기' : '준비 중이에요' }}
                  <template #trailing>↗</template>
                </AppButton>
              </div>
            </AppCard>

            <AppCard as="article" variant="dark" padding="none" class="service-card dark">
              <div class="icon-box" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="2" y="5" width="15" height="14" rx="2" />
                  <path d="m17 10 5-3v10l-5-3z" />
                </svg>
              </div>
              <h2>AI 가상면접</h2>
              <p class="description">
                기업·직무에 맞춘 AI 면접관과 대화하고 답변·자세 피드백을 받아 보세요.
              </p>
              <ul class="feature-list">
                <li>실전 면접 질문과 꼬리 질문</li>
                <li>음성·키보드 답변 연습</li>
                <li>면접 종료 후 종합 피드백</li>
              </ul>
              <div class="card-actions">
                <AppButton size="lg" block justify="between" @click="emit('open-interview')">
                  AI 가상면접 시작
                  <template #trailing>↗</template>
                </AppButton>
              </div>
            </AppCard>
          </div>

          <section class="roadmap" aria-labelledby="roadmap-title">
            <h2 id="roadmap-title">취업 준비가 하나로 이어집니다</h2>
            <ol class="roadmap-steps">
              <li><span class="step-number" aria-hidden="true">1</span>자기소개서 입력</li>
              <li><span class="step-number" aria-hidden="true">2</span>AI 분석 및 첨삭</li>
              <li><span class="step-number" aria-hidden="true">3</span>자기소개서 기반 면접</li>
              <li><span class="step-number" aria-hidden="true">4</span>면접 피드백</li>
            </ol>
          </section>
        </div>
      </section>
    </main>

    <AppFooter />
  </div>
</template>

<style scoped>
/* 홈 화면 전용 레이아웃 — 값은 global.css의 토큰만 사용합니다. */
.coach-home {
  min-height: 100vh;
  background: var(--color-bg);
  color: var(--color-text);
  overflow-x: clip;
}
.content { width: 100%; }

/* 1. 히어로 */
.hero {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: var(--space-12);
  min-height: 70vh;
  min-height: 70svh;
  padding: var(--space-16) var(--space-6) var(--space-10);
  text-align: center;
}
.hero-copy {
  display: flex;
  flex-direction: column;
  align-items: center;
  max-width: 960px;
  animation: hero-appear .72s ease-out both;
}
.hero h1 {
  margin: 0 0 var(--space-6);
  font-size: var(--fs-fluid-hero);
  font-weight: var(--fw-extrabold);
  line-height: 1.3;
  letter-spacing: -.05em;
  word-break: keep-all;
}
.hero-lead {
  max-width: 34em;
  margin: 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-fluid-lead);
  line-height: 1.8;
  word-break: keep-all;
}
.hero-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-3);
  margin-top: var(--space-10);
}
.hero-actions > * { min-width: 200px; }
.demo-entry {
  margin: var(--space-4) 0 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-md);
  line-height: 1.7;
  word-break: keep-all;
}
.demo-link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-brand);
  font: inherit;
  font-weight: var(--fw-bold);
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
.demo-link:hover { color: var(--color-brand-hover); }
.demo-link:focus-visible { outline: none; border-radius: var(--radius-sm); box-shadow: var(--focus-ring); }

.scroll-cue {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text-muted);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  cursor: pointer;
}
.scroll-cue svg { width: 16px; height: 16px; transition: transform .2s ease; }
.scroll-cue:hover { color: var(--color-brand); }
.scroll-cue:hover svg { transform: translateY(3px); }
.scroll-cue:focus-visible { outline: none; box-shadow: var(--focus-ring); }

/* 2. 서비스 카드 */
.services {
  padding: var(--space-10) 0 var(--space-16);
  scroll-margin-top: var(--space-4);
}
.services-inner { width: min(1200px, calc(100% - var(--space-12))); margin: 0 auto; }
.service-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: stretch;
  gap: var(--space-6);
}
.service-grid .service-card {
  display: flex;
  flex-direction: column;
  padding: var(--space-10);
  border-radius: var(--radius-xl);
  transition: transform .25s ease, box-shadow .25s ease;
}
.service-grid .service-card:hover { transform: translateY(-3px); box-shadow: var(--shadow-md); }
.icon-box {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  margin-bottom: var(--space-6);
  border-radius: var(--radius-lg);
  background: var(--color-brand-subtle);
  color: var(--color-brand);
}
.dark .icon-box { background: var(--color-surface-dark-raised); color: var(--color-brand-on-dark); }
.icon-box svg { width: 24px; height: 24px; }
.service-card h2 {
  margin: 0 0 var(--space-3);
  font-size: var(--fs-fluid-card);
  letter-spacing: -.8px;
}
.description {
  margin: 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-fluid-md);
  line-height: 1.8;
  word-break: keep-all;
}
.dark .description { color: var(--color-text-on-dark-muted); }
.feature-list {
  display: grid;
  gap: var(--space-3);
  margin: var(--space-6) 0 var(--space-8);
  padding: var(--space-6) 0 0;
  border-top: 1px solid var(--color-border);
  list-style: none;
  color: var(--color-text-secondary);
  font-size: var(--fs-fluid-sm);
  line-height: 1.6;
}
.dark .feature-list { border-top-color: var(--color-border-dark); color: var(--color-text-on-dark-muted); }
.feature-list li {
  position: relative;
  padding-left: var(--space-6);
}
/* 체크 표시 */
.feature-list li::before {
  content: '';
  position: absolute;
  left: 2px;
  top: .45em;
  width: 10px;
  height: 6px;
  border-left: 2px solid var(--color-brand);
  border-bottom: 2px solid var(--color-brand);
  transform: rotate(-45deg);
}
.dark .feature-list li::before { border-color: var(--color-brand-on-dark); }
.card-actions { display: grid; gap: var(--space-3); margin-top: auto; }

/* 3. 진행 단계 */
.roadmap { padding-top: var(--space-16); text-align: center; }
.roadmap h2 {
  margin: 0 0 var(--space-8);
  font-size: var(--fs-fluid-section);
  letter-spacing: -.7px;
}
.roadmap-steps {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-4);
  margin: 0;
  padding: 0;
  list-style: none;
  counter-reset: none;
}
.roadmap-steps li {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  color: var(--color-text-secondary);
  font-size: var(--fs-md);
  font-weight: var(--fw-semibold);
  word-break: keep-all;
}
/* 단계 사이 연결선 */
.roadmap-steps li + li::before {
  content: '';
  position: absolute;
  top: 18px;
  right: calc(50% + 26px);
  width: calc(100% - 52px + var(--space-4));
  height: 1px;
  background: var(--color-border-strong);
}
.step-number {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: var(--radius-circle);
  background: var(--color-brand-subtle);
  color: var(--color-brand);
  font-size: var(--fs-base);
  font-weight: var(--fw-bold);
}

@keyframes hero-appear { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }

/* 태블릿 */
@media (max-width: 1024px) {
  .service-grid .service-card { padding: var(--space-8); }
}

/* 좁은 태블릿·모바일: 카드 한 줄에 하나 */
@media (max-width: 720px) {
  .service-grid { grid-template-columns: minmax(0, 1fr); gap: var(--space-4); }
  .services-inner { width: calc(100% - var(--space-8)); }
  .roadmap-steps { grid-template-columns: repeat(2, minmax(0, 1fr)); row-gap: var(--space-6); }
  .roadmap-steps li + li::before { display: none; }
}

@media (max-width: 600px) {
  .hero {
    min-height: 0;
    gap: var(--space-8);
    padding: var(--space-12) var(--space-5) var(--space-6);
  }
  .hero h1 { font-size: var(--fs-fluid-hero-sm); line-height: 1.4; letter-spacing: -.045em; }
  .hero-lead { font-size: var(--fs-md); }
  .hero-actions { flex-direction: column; align-self: stretch; width: 100%; margin-top: var(--space-8); }
  .hero-actions > * { width: 100%; min-width: 0; }
  .services { padding: var(--space-6) 0 var(--space-12); }
  .service-grid .service-card { padding: var(--space-6); }
  .service-card h2 { font-size: var(--fs-3xl); }
  .roadmap { padding-top: var(--space-12); }
}

@media (max-height: 690px) and (min-width: 601px) {
  .hero { min-height: 0; padding-top: var(--space-12); }
  .hero h1 { font-size: var(--fs-fluid-hero-short); }
}

@media (prefers-reduced-motion: reduce) {
  .hero-copy { animation: none; }
  .scroll-cue svg, .service-grid .service-card { transition: none; }
}
</style>
