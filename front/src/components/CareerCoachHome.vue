<script setup>
import { ref } from 'vue'
import AppHeader from './common/AppHeader.vue'
import AppFooter from './common/AppFooter.vue'
import AppCard from './common/AppCard.vue'
import AppButton from './common/AppButton.vue'

// 기존 App.vue와 연동되는 props / 이벤트 이름을 그대로 유지합니다.
defineProps({
  resumeReady: { type: Boolean, default: false }
})
const emit = defineEmits(['open-interview', 'open-resume', 'open-resume-edit'])

const servicesSection = ref(null)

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
    <!-- 1. 브랜드 헤더: 스크롤과 함께 자연스럽게 위로 올라갑니다. -->
    <AppHeader />

    <main class="content">
      <!-- 2. 첫 화면: 사용자의 화면 높이에 맞춘 독립 히어로 섹션 -->
      <section class="hero" aria-labelledby="coach-hero-title">
        <div class="hero-copy">
          <h1 id="coach-hero-title">
            자기소개서부터 실전 면접까지<br />하나의 흐름으로
          </h1>
          <p>
            나의 경험을 정리하고 자기소개서를 완성한 뒤<br class="wide-only" />
            실제 면접처럼 연습해 보세요
          </p>
        </div>

        <!-- 얇고 긴 아래쪽 화살표: 클릭하면 2번째 화면으로 부드럽게 이동 -->
        <button
          type="button"
          class="scroll-cue"
          aria-label="아래로 이동해 서비스 보기"
          @click="scrollToServices"
        >
          <svg class="scroll-arrow" viewBox="0 0 30 86" fill="none" aria-hidden="true">
            <path d="M15 2V81M3 69L15 81L27 69" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </section>

      <!-- 3. 두 번째 화면: 서비스 선택 카드 및 진행 단계 -->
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
              <ul>
                <li>문항 의도 및 직무 적합성 분석</li>
                <li>추상적·반복적 표현 개선</li>
                <li>실제 경험을 살리는 첨삭</li>
              </ul>
              <div class="action-group">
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
              <ul>
                <li>실전 면접 질문과 꼬리 질문</li>
                <li>음성·키보드 답변 연습</li>
                <li>면접 종료 후 종합 피드백</li>
              </ul>
              <AppButton size="lg" block justify="between" class="card-action" @click="emit('open-interview')">
                AI 가상면접 시작
                <template #trailing>↗</template>
              </AppButton>
            </AppCard>
          </div>

          <section class="roadmap" aria-label="취업 준비 흐름">
            <h2>취업 준비가 하나로 이어집니다</h2>
            <div class="roadmap-steps">
              <span>01 자기소개서 입력</span><b aria-hidden="true">→</b>
              <span>02 AI 분석 및 첨삭</span><b aria-hidden="true">→</b>
              <span>03 자기소개서 기반 면접</span><b aria-hidden="true">→</b>
              <span>04 면접 피드백</span>
            </div>
          </section>
        </div>
      </section>
    </main>

    <AppFooter />
  </div>
</template>

<style scoped>
/* 기본 레이아웃 — 홈 화면만 적용, 다른 페이지에는 영향이 없습니다. */
.coach-home {
  --header-h: 76px;
  min-height: 100vh;
  background: var(--color-bg);
  color: var(--color-text);
  overflow-x: clip;
}
.coach-home, .coach-home * { box-sizing: border-box; }
.eyebrow, .card-head {
  color: var(--color-text-muted);
  font-size: var(--fs-xs);
  font-weight: var(--fw-bold);
  letter-spacing: 1.8px;
}
.content { width: 100%; }

/* 첫 화면: 헤더 + 히어로의 합이 뷰포트 한 화면을 차지합니다. */
.hero {
  position: relative;
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: calc(100vh - var(--header-h));
  min-height: calc(100svh - var(--header-h));
  padding: 70px 24px 155px;
  text-align: center;
  isolation: isolate;
}
.hero-copy {
  max-width: 1300px;
  animation: hero-appear .72s ease-out both;
}
.hero h1 {
  margin: 28px 0 40px;
  font-size: var(--fs-fluid-hero);
  font-weight: var(--fw-extrabold);
  line-height: 1.32;
  letter-spacing: -.055em;
  word-break: keep-all;
}
.hero p {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--fs-fluid-lead);
  line-height: 2.05;
  word-break: keep-all;
}

/* 스크롤 유도: 긴 가는 화살표를 히어로 맨 아래에 배치 */
.scroll-cue {
  position: absolute;
  left: 50%;
  bottom: 28px;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 9px;
  width: 180px;
  padding: 10px 12px 4px;
  border: 0;
  border-radius: var(--radius-xl);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
}
.scroll-cue-label {
  color: var(--color-text-muted);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-bold);
  letter-spacing: 2.2px;
  white-space: nowrap;
}
.scroll-arrow { width: 28px; height: 75px; transition: transform .25s ease, color .25s ease; }
.scroll-cue:hover .scroll-arrow { transform: translateY(6px); color: var(--color-brand); }
.scroll-cue:hover .scroll-cue-label { color: var(--color-brand); }
.scroll-cue:focus-visible { outline: 2px solid var(--color-brand); outline-offset: 5px; }

/* 두 번째 화면: 본문 폭과 카드 / 단계 안내 영역을 하나의 섹션에 구성 */
.services {
  min-height: 100vh;
  min-height: 100svh;
  padding: clamp(30px, 4.2vw, 65px) 0 42px;
  background: var(--color-bg);
  scroll-margin-top: 0;
}
.services-inner { width: min(1500px, calc(100% - 6vw)); margin: 0 auto; }
.service-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 28px; }
.service-grid .service-card {
  min-height: clamp(415px, 52vh, 510px);
  padding: clamp(28px, 3.2vw, 48px);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl);
  display: flex;
  flex-direction: column;
  transition: transform .25s ease, box-shadow .25s ease;
}
.service-grid .service-card:hover { transform: translateY(-3px); box-shadow: var(--shadow-md); }
.card-head { display: flex; justify-content: space-between; gap: 12px; align-items: center; }
.card-head small {
  padding: 6px 11px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
  color: var(--color-text-muted);
  font-size: var(--fs-xs);
  font-weight: var(--fw-semibold);
  letter-spacing: 0;
  white-space: nowrap;
}
.dark .card-head small { color: var(--color-text-on-dark-muted); border-color: var(--color-border-dark); }
.icon-box {
  width: 55px;
  height: 55px;
  margin: 0 0 22px;
  border-radius: var(--radius-lg);
  background: var(--color-surface-muted);
  display: grid;
  place-items: center;
}
.dark .icon-box { background: var(--color-surface-dark-raised); }
.icon-box svg { width: 29px; height: 29px; }
.service-card h2 { margin: 0 0 16px; font-size: var(--fs-fluid-card); letter-spacing: -.8px; }
.description {
  margin: 0;
  min-height: 64px;
  color: var(--color-text-muted);
  font-size: var(--fs-fluid-md);
  line-height: 1.8;
  word-break: keep-all;
}
.dark .description { color: var(--color-text-on-dark-muted); }
.service-card ul {
  display: grid;
  gap: 11px;
  margin: 0;
  padding: 24px 0 31px 21px;
  color: var(--color-text-muted);
  font-size: var(--fs-fluid-sm);
  line-height: 1.6;
}
.dark ul { color: var(--color-text-on-dark-muted); }
.action-group { display: grid; gap: 10px; margin-top: auto; }
.card-action { margin-top: auto; }

.roadmap { padding: clamp(55px, 6vw, 90px) 0 25px; text-align: center; }
.roadmap h2 { margin: 17px 0 32px; font-size: var(--fs-fluid-section); letter-spacing: -.7px; }
.roadmap-steps { display: flex; justify-content: center; align-items: center; gap: clamp(8px, 2vw, 30px); font-size: var(--fs-md); }
.roadmap-steps b { color: var(--color-text-on-dark-muted); }
.roadmap p { margin: 26px 0 0; color: var(--color-text-muted); font-size: var(--fs-sm); }
@keyframes hero-appear { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }

@media (max-width: 900px) {
  .service-grid { grid-template-columns: 1fr; }
  .services-inner { width: min(700px, calc(100% - 36px)); }
  .service-card { min-height: 400px; }
  .roadmap-steps { flex-wrap: wrap; gap: 12px; }
  .roadmap-steps b { display: none; }
}
@media (max-width: 600px) {
  .coach-home { --header-h: 64px; }
  .hero { padding: 60px 20px 145px; }
  .hero h1 { margin: 24px 0 25px; font-size: var(--fs-fluid-hero-sm); letter-spacing: -.045em; line-height: 1.4; }
  .hero p { font-size: var(--fs-md); }
  .wide-only { display: none; }
  .scroll-cue { bottom: 17px; }
  .scroll-arrow { height: 62px; }
  .services { padding: 26px 0 35px; }
  .service-grid { gap: 18px; }
  .service-card { min-height: 400px; padding: 28px 24px; }
  .service-card h2 { font-size: var(--fs-4xl); }
  .icon-box { margin: 0 0 19px; }
  .description { min-height: 0; }
  .service-card ul { padding-top: 21px; }
  .roadmap { padding: 64px 0 28px; }
  .roadmap-steps span { width: calc(50% - 16px); }
}
@media (max-height: 690px) and (min-width: 601px) {
  .hero { padding-top: 20px; padding-bottom: 130px; }
  .hero h1 { margin: 15px 0 24px; font-size: var(--fs-fluid-hero-short); }
  .scroll-cue { bottom: 12px; }
  .scroll-arrow { height: 55px; }
}
@media (prefers-reduced-motion: reduce) {
  .hero-copy { animation: none; }
  .scroll-arrow, .service-card { transition: none; }
}
</style>
