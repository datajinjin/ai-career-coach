<script setup>
import { ref } from 'vue'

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
    <header class="site-header">
      <strong class="brand" aria-label="AI Career Coach">
        <span class="brand-ai">AI</span>
        <span class="brand-career">CAREER</span>
        <span class="brand-coach">COACH</span>
      </strong>
      <span class="header-en">RESUME · INTERVIEW · FEEDBACK</span>
    </header>

    <main class="content">
      <!-- 2. 첫 화면: 사용자의 화면 높이에 맞춘 독립 히어로 섹션 -->
      <section class="hero" aria-labelledby="coach-hero-title">
        <div class="hero-copy">
          <span class="eyebrow">YOUR CAREER STARTS HERE</span>
          <h1 id="coach-hero-title">
            자기소개서부터 실전 면접까지<br />하나의 흐름으로
          </h1>
          <p>
            나의 경험을 정리하고 자기소개서를 완성한 뒤<br class="wide-only" />
            실제 면접처럼 연습하며 취업 준비를 이어가세요
          </p>
        </div>

        <!-- 얇고 긴 아래쪽 화살표: 클릭하면 2번째 화면으로 부드럽게 이동 -->
        <button
          type="button"
          class="scroll-cue"
          aria-label="아래로 이동하여 자기소개서 코칭과 AI 가상면접 서비스를 확인하기"
          @click="scrollToServices"
        >
          <span class="scroll-cue-label">SCROLL TO EXPLORE</span>
          <svg class="scroll-arrow" viewBox="0 0 30 86" fill="none" aria-hidden="true">
            <path d="M15 2V81M3 69L15 81L27 69" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </section>

      <!-- 3. 두 번째 화면: 서비스 선택 카드 및 진행 단계 -->
      <section ref="servicesSection" class="services" aria-label="AI 취업 코치 서비스 선택">
        <div class="services-inner">
          <div class="service-grid">
            <article class="service-card">
              <div class="card-head">
                <span>01 / RESUME COACHING</span>
                <small>{{ resumeReady ? '이용 가능' : '준비 중' }}</small>
              </div>
              <div class="icon-box" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <path d="M14 2v6h6M8 13h8M8 17h5" />
                </svg>
              </div>
              <h2>자기소개서 코칭</h2>
              <p class="description">
                기업·직무에 맞춰 자기소개서의 내용과 표현을 점검하고 개선 방향을 제안합니다.
              </p>
              <ul>
                <li>문항 의도 및 직무 적합성 분석</li>
                <li>추상적·반복적 표현 개선</li>
                <li>실제 경험을 살리는 첨삭</li>
              </ul>
              <div class="action-group">
                <button
                  type="button"
                  class="action outline"
                  :disabled="!resumeReady"
                  @click="emit('open-resume')"
                >
                  {{ resumeReady ? '자기소개서 코칭 시작' : '준비 중입니다' }}
                  <span aria-hidden="true">↗</span>
                </button>
                <button
                  type="button"
                  class="action outline"
                  :disabled="!resumeReady"
                  @click="emit('open-resume-edit')"
                >
                  {{ resumeReady ? 'AI 첨삭 받기' : '준비 중입니다' }}
                  <span aria-hidden="true">↗</span>
                </button>
              </div>
            </article>

            <article class="service-card dark">
              <div class="card-head"><span>02 / AI INTERVIEW</span><small>이용 가능</small></div>
              <div class="icon-box" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="2" y="5" width="15" height="14" rx="2" />
                  <path d="m17 10 5-3v10l-5-3z" />
                </svg>
              </div>
              <h2>AI 가상면접</h2>
              <p class="description">
                기업·직무에 맞춘 면접관과 실제처럼 대화하고 답변 및 자세 분석 결과를 확인합니다.
              </p>
              <ul>
                <li>실전 면접 질문과 꼬리 질문</li>
                <li>음성·키보드 답변 연습</li>
                <li>면접 종료 후 종합 피드백</li>
              </ul>
              <button type="button" class="action primary" @click="emit('open-interview')">
                AI 가상면접 시작 <span aria-hidden="true">↗</span>
              </button>
            </article>
          </div>

          <section class="roadmap" aria-label="취업 준비 흐름">
            <span class="eyebrow">YOUR NEXT STEP</span>
            <h2>취업 준비가 하나로 이어집니다</h2>
            <div class="roadmap-steps">
              <span>01 자기소개서 입력</span><b aria-hidden="true">→</b>
              <span>02 AI 분석 및 첨삭</span><b aria-hidden="true">→</b>
              <span>03 자기소개서 기반 면접</span><b aria-hidden="true">→</b>
              <span>04 통합 피드백</span>
            </div>
            <p>자기소개서를 점검하고, 실제 면접에서 경험을 설명하며 피드백까지 확인하세요.</p>
          </section>
        </div>
      </section>
    </main>

    <footer class="site-footer">
      <span>AI CAREER COACH</span>
      <span>취업 준비를 위한 AI 연습 서비스</span>
    </footer>
  </div>
</template>

<style scoped>
/* 기본 레이아웃 — 홈 화면만 적용, 다른 페이지에는 영향이 없습니다. */
.coach-home {
  --header-h: 76px;
  min-height: 100vh;
  background: #f8f8f8;
  color: #111;
  font-family: inherit;
  overflow-x: clip;
}
.coach-home, .coach-home * { box-sizing: border-box; }
.site-header {
  height: var(--header-h);
  padding: 0 clamp(22px, 4.3vw, 82px);
  border-bottom: 1px solid #e7e7e7;
  background: #fff;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: clamp(17px, 1.4vw, 23px);
  font-weight: 800;
  letter-spacing: -.5px;
  white-space: nowrap;
}
.brand-ai, .brand-coach { color: #111; }
.brand-career { color: #2b66c3; }
.header-en, .eyebrow, .card-head {
  color: #969696;
  font-size: 11px;
  font-weight: 750;
  letter-spacing: 1.8px;
}
.header-en { white-space: nowrap; }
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
  font-size: clamp(38px, 5vw, 76px);
  font-weight: 800;
  line-height: 1.32;
  letter-spacing: -.055em;
  word-break: keep-all;
}
.hero p {
  margin: 0;
  color: #777;
  font-size: clamp(13px, 1.05vw, 18px);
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
  border-radius: 12px;
  background: transparent;
  color: #333;
  cursor: pointer;
  font-family: inherit;
}
.scroll-cue-label {
  color: #888;
  font-size: 10px;
  font-weight: 750;
  letter-spacing: 2.2px;
  white-space: nowrap;
}
.scroll-arrow { width: 28px; height: 75px; transition: transform .25s ease, color .25s ease; }
.scroll-cue:hover .scroll-arrow { transform: translateY(6px); color: #2b66c3; }
.scroll-cue:hover .scroll-cue-label { color: #2b66c3; }
.scroll-cue:focus-visible { outline: 2px solid #2b66c3; outline-offset: 5px; }

/* 두 번째 화면: 본문 폭과 카드 / 단계 안내 영역을 하나의 섹션에 구성 */
.services {
  min-height: 100vh;
  min-height: 100svh;
  padding: clamp(30px, 4.2vw, 65px) 0 42px;
  background: #f8f8f8;
  scroll-margin-top: 0;
}
.services-inner { width: min(1500px, calc(100% - 6vw)); margin: 0 auto; }
.service-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 28px; }
.service-card {
  min-height: clamp(415px, 52vh, 510px);
  padding: clamp(28px, 3.2vw, 48px);
  border: 1px solid #e1e1e1;
  border-radius: 15px;
  background: #fff;
  display: flex;
  flex-direction: column;
  box-shadow: 0 1px 0 rgba(0, 0, 0, .015);
  transition: transform .25s ease, box-shadow .25s ease;
}
.service-card:hover { transform: translateY(-3px); box-shadow: 0 18px 42px rgba(0, 0, 0, .035); }
.service-card.dark { border-color: #171717; background: #171717; color: #fff; }
.card-head { display: flex; justify-content: space-between; gap: 12px; align-items: center; }
.card-head small {
  padding: 6px 11px;
  border: 1px solid #ddd;
  border-radius: 100px;
  color: #777;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0;
  white-space: nowrap;
}
.dark .card-head small { color: #ddd; border-color: #555; }
.icon-box {
  width: 55px;
  height: 55px;
  margin: 38px 0 22px;
  border-radius: 10px;
  background: #f2f2f2;
  display: grid;
  place-items: center;
}
.dark .icon-box { background: #333; }
.icon-box svg { width: 29px; height: 29px; }
.service-card h2 { margin: 0 0 16px; font-size: clamp(25px, 2vw, 34px); letter-spacing: -.8px; }
.description {
  margin: 0;
  min-height: 64px;
  color: #777;
  font-size: clamp(13px, .9vw, 15px);
  line-height: 1.8;
  word-break: keep-all;
}
.dark .description { color: #ccc; }
.service-card ul {
  display: grid;
  gap: 11px;
  margin: 0;
  padding: 24px 0 31px 21px;
  color: #777;
  font-size: clamp(12px, .85vw, 14px);
  line-height: 1.6;
}
.dark ul { color: #ccc; }
.action {
  width: 100%;
  padding: 18px 22px;
  display: flex;
  justify-content: space-between;
  gap: 8px;
  align-items: center;
  margin-top: auto;
  border-radius: 7px;
  font-size: 14px;
  font-weight: 750;
  font-family: inherit;
  cursor: pointer;
}
.action-group { display: grid; gap: 10px; margin-top: auto; }
.action-group .action { margin-top: 0; }
.action.outline { background: #fff; color: #111; border: 1px solid #d8d8d8; }
.action.outline:hover:enabled { border-color: #111; background: #fbfbfb; }
.action.outline:disabled { background: #fafafa; color: #aaa; cursor: not-allowed; }
.action.primary { background: #fff; color: #111; border: 1px solid #fff; }
.action.primary:hover { background: #e9e9e9; }
.action:focus-visible { outline: 3px solid #2b66c3; outline-offset: 3px; }

.roadmap { padding: clamp(55px, 6vw, 90px) 0 25px; text-align: center; }
.roadmap h2 { margin: 17px 0 32px; font-size: clamp(21px, 1.8vw, 29px); letter-spacing: -.7px; }
.roadmap-steps { display: flex; justify-content: center; align-items: center; gap: clamp(8px, 2vw, 30px); font-size: 13px; }
.roadmap-steps b { color: #c1c1c1; }
.roadmap p { margin: 26px 0 0; color: #999; font-size: 12px; }
.site-footer {
  padding: 24px clamp(22px, 4.3vw, 82px);
  border-top: 1px solid #e8e8e8;
  background: #fff;
  display: flex;
  justify-content: space-between;
  gap: 15px;
  color: #999;
  font-size: 11px;
}
@keyframes hero-appear { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }

@media (max-width: 900px) {
  .service-grid { grid-template-columns: 1fr; }
  .services-inner { width: min(700px, calc(100% - 36px)); }
  .service-card { min-height: 400px; }
  .roadmap-steps { flex-wrap: wrap; gap: 12px; }
  .roadmap-steps b { display: none; }
}
@media (max-width: 600px) {
  .coach-home { --header-h: 66px; }
  .site-header { padding: 0 20px; }
  .header-en { display: none; }
  .hero { padding: 60px 20px 145px; }
  .hero h1 { margin: 24px 0 25px; font-size: clamp(29px, 8vw, 43px); letter-spacing: -.045em; line-height: 1.4; }
  .hero p { font-size: 13px; }
  .wide-only { display: none; }
  .scroll-cue { bottom: 17px; }
  .scroll-arrow { height: 62px; }
  .services { padding: 26px 0 35px; }
  .service-grid { gap: 18px; }
  .service-card { min-height: 400px; padding: 28px 24px; }
  .service-card h2 { font-size: 27px; }
  .icon-box { margin: 27px 0 19px; }
  .description { min-height: 0; }
  .service-card ul { padding-top: 21px; }
  .roadmap { padding: 64px 0 28px; }
  .roadmap-steps span { width: calc(50% - 16px); }
  .site-footer { flex-direction: column; }
}
@media (max-height: 690px) and (min-width: 601px) {
  .hero { padding-top: 20px; padding-bottom: 130px; }
  .hero h1 { margin: 15px 0 24px; font-size: clamp(34px, 4.4vw, 60px); }
  .scroll-cue { bottom: 12px; }
  .scroll-arrow { height: 55px; }
}
@media (prefers-reduced-motion: reduce) {
  .hero-copy { animation: none; }
  .scroll-arrow, .service-card { transition: none; }
}
</style>
