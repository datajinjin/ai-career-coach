<script setup>
import { computed } from 'vue'

// AI 분석 완료 시 App.vue로부터 실제 분석 결과를 전달받습니다.
const props = defineProps({
  result: { type: Object, required: true }
})
const emit = defineEmits(['back', 'edit-resume', 'start-interview'])

const analysis = computed(() => props.result?.analysis || {})
const entries = computed(() => Array.isArray(props.result?.entries) ? props.result.entries : [])
const analyzedEntry = computed(() =>
  entries.value.find(item => item.id === props.result?.selectedEntryId) || entries.value[0] || null
)
const analyzedIndex = computed(() => Math.max(1, entries.value.findIndex(item => item.id === analyzedEntry.value?.id) + 1))
const numberOfCompletedEntries = computed(() => entries.value.filter(item => item?.question?.trim() && item?.answer?.trim()).length)

function assessmentClass(assessment) {
  if (assessment === '좋음') return 'good'
  if (assessment === '보완 필요') return 'needs-work'
  return 'average'
}
</script>

<template>
  <div class="analysis-page">
    <header class="topbar">
      <strong class="brand" aria-label="AI Career Coach">
        <span>AI</span><span class="brand-accent">CAREER</span><span>COACH</span>
      </strong>
      <button type="button" class="home-link" @click="emit('back')">← 홈</button>
    </header>

    <main class="content">
      <div class="headline">
        <div>
          <h1>AI 자기소개서 분석 결과</h1>
          <p>강점과 보완할 방향을 정리했어요.</p>
        </div>
        <span class="result-pill">분석 완료</span>
      </div>

      <section class="target-strip" aria-label="분석 대상">
        <div>
          <small>지원 기업</small>
          <strong>{{ result.company }}</strong>
        </div>
        <div>
          <small>지원 직무</small>
          <strong>{{ result.position }}</strong>
        </div>
        <div>
          <small>분석한 문항</small>
          <strong>문항 {{ String(analyzedIndex).padStart(2, '0') }}</strong>
        </div>
      </section>

      <section v-if="analyzedEntry" class="card original-card">
        <h2>분석한 자기소개서</h2>
        <div class="original-question">{{ analyzedEntry.question }}</div>
        <p class="original-answer">{{ analyzedEntry.answer }}</p>
        <span class="footnote">면접에서는 작성을 마친 다른 문항도 함께 참고해요.</span>
      </section>

      <section class="card">
        <div class="section-title"><h2>종합 평가</h2></div>
        <p class="summary">{{ analysis.summary || '분석 내용을 확인할 수 없습니다.' }}</p>
      </section>

      <section v-if="analysis.criteria?.length" class="card">
        <div class="section-title"><h2>항목별 평가</h2></div>
        <div class="criteria-grid">
          <article v-for="(criterion, index) in analysis.criteria" :key="index" class="criterion">
            <div class="criterion-head">
              <strong>{{ criterion.name }}</strong>
              <span :class="['assessment', assessmentClass(criterion.assessment)]">{{ criterion.assessment }}</span>
            </div>
            <p>{{ criterion.reason }}</p>
          </article>
        </div>
      </section>

      <section v-if="analysis.strengths?.length" class="card">
        <div class="section-title"><h2>잘 작성된 부분</h2></div>
        <ul class="plain-list"><li v-for="(item, i) in analysis.strengths" :key="i">{{ item }}</li></ul>
      </section>

      <section v-if="analysis.improvements?.length" class="card">
        <div class="section-title"><h2>문장별 개선 제안</h2></div>
        <div class="improvement-list">
          <article v-for="(item, i) in analysis.improvements" :key="i" class="improvement">
            <span class="improvement-number">{{ String(i + 1).padStart(2, '0') }}</span>
            <p v-if="item.original"><strong>원문</strong>{{ item.original }}</p>
            <p><strong>보완할 점</strong>{{ item.issue }}</p>
            <p class="suggestion"><strong>개선 방향</strong>{{ item.suggestion }}</p>
          </article>
        </div>
      </section>

      <div class="detail-grid">
        <section v-if="analysis.questionsToClarify?.length" class="card">
          <div class="section-title"><h2>더 구체화하면 좋은 내용</h2></div>
          <ul class="plain-list"><li v-for="(item, i) in analysis.questionsToClarify" :key="i">{{ item }}</li></ul>
        </section>
        <section v-if="analysis.interviewQuestions?.length" class="card">
          <div class="section-title"><h2>예상 면접 질문</h2></div>
          <ul class="plain-list"><li v-for="(item, i) in analysis.interviewQuestions" :key="i">{{ item }}</li></ul>
          <p class="footnote">실제 모의면접에서는 자기소개서와 답변에 맞춰 새 질문을 만들어요.</p>
        </section>
      </div>

      <section class="next-step">
        <div>
          <h2>이 자기소개서로 면접을 연습해 보세요</h2>
          <p>기업·직무가 자동으로 입력되고, AI 면접관이 작성한 경험을 바탕으로 질문해요.</p>
          <span class="context-count">작성한 문항 {{ numberOfCompletedEntries }}개 · 최대 5개 문항 참고</span>
        </div>
        <div class="buttons">
          <button type="button" class="edit-button" @click="emit('edit-resume')">← 자기소개서 수정하기</button>
          <button type="button" class="interview-button" @click="emit('start-interview')">이 자기소개서로 면접 시작 ↗</button>
        </div>
      </section>
      <p class="disclaimer">분석 결과는 참고용이며 실제 기업의 평가나 AI 작성 여부 판정이 아니에요. 면접을 시작하면 질문을 만들기 위해 자기소개서 일부가 OpenAI로 전송돼요.</p>
    </main>
  </div>
</template>

<style scoped>
.analysis-page { min-height: 100dvh; background: #f7f7f7; color: #111; }
.topbar { min-height: 76px; padding: 0 clamp(22px,5vw,80px); background: #fff; border-bottom: 1px solid #e8e8e8; display: flex; justify-content: space-between; align-items: center; gap: 15px; }
.brand { display: inline-flex; align-items: center; gap: 5px; font-size: var(--fs-xl); letter-spacing: -.5px; font-weight: var(--fw-extrabold); white-space: nowrap; }
.brand-accent { color: #2b66c3; }
.home-link { padding: 10px 15px; background: #fff; border: 1px solid #ddd; border-radius: 6px; font-size: var(--fs-sm); font-weight: var(--fw-semibold); cursor: pointer; }
.content { width: min(1160px,calc(100% - 42px)); margin: 0 auto; padding: 46px 0 72px; }
.eyebrow { display: block; color: #999; font-size: var(--fs-2xs); font-weight: var(--fw-extrabold); letter-spacing: 1.5px; }
.headline { display: flex; justify-content: space-between; align-items: center; gap: 20px; margin-bottom: 23px; }
.headline h1 { margin: 0 0 9px; font-size: var(--fs-fluid-title); letter-spacing: -1.1px; }
.headline p { color: #888; font-size: var(--fs-md); margin: 0; }
.result-pill { background: #eaf2ff; color: #285eaa; padding: 8px 12px; border-radius: 20px; white-space: nowrap; font-size: var(--fs-xs); font-weight: var(--fw-bold); }
.target-strip { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 14px; background: #171717; color: #fff; border-radius: 9px; padding: 25px 29px; margin-bottom: 18px; }
.target-strip div { min-width: 0; display: flex; flex-direction: column; gap: 9px; }
.target-strip small { color: #a9a9a9; font-size: var(--fs-xs); }
.target-strip strong { font-size: var(--fs-lg); overflow-wrap: anywhere; }
.card { background: #fff; border: 1px solid #e5e5e5; border-radius: 9px; margin-bottom: 17px; padding: 28px 30px; min-width: 0; }
.section-title { margin-bottom: 18px; }
.section-title h2,.original-card h2 { font-size: var(--fs-xl); margin: 0; letter-spacing: -.5px; }
.original-question { margin: 20px 0 12px; font-size: var(--fs-base); font-weight: var(--fw-bold); line-height: 1.7; }
.original-answer { background: #f8f8f8; border-radius: 6px; padding: 19px; white-space: pre-wrap; overflow-wrap: anywhere; color: #444; font-size: var(--fs-md); line-height: 1.9; }
.summary { color: #444; line-height: 1.9; font-size: var(--fs-base); white-space: pre-wrap; margin: 0; }
.criteria-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 13px; }
.criterion { border-radius: 7px; background: #f8f8f8; padding: 21px; }
.criterion-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.criterion-head strong { font-size: var(--fs-md); }
.criterion p { color: #666; font-size: var(--fs-sm); line-height: 1.9; margin: 12px 0 0; white-space: pre-wrap; }
.assessment { padding: 6px 9px; border-radius: 5px; white-space: nowrap; font-size: var(--fs-2xs); font-weight: var(--fw-bold); }
.assessment.good { background: #ebf5ee; color: #297147; }
.assessment.average { background: #f5f2e8; color: #8e672b; }
.assessment.needs-work { background: #fdeaea; color: #aa3434; }
.plain-list { padding-left: 20px; margin: 0; color: #444; font-size: var(--fs-md); line-height: 1.9; }
.plain-list li + li { margin-top: 9px; }
.improvement-list { display: grid; gap: 12px; }
.improvement { border: 1px solid #ececec; border-radius: 7px; padding: 18px 20px; }
.improvement-number { font-size: var(--fs-xs); font-weight: var(--fw-bold); color: #2b66c3; }
.improvement p { color: #555; font-size: var(--fs-md); line-height: 1.8; margin: 12px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.improvement p strong { display: inline-block; margin-right: 12px; color: #111; }
.improvement .suggestion { background: #f0f5fd; border-radius: 6px; padding: 13px; }
.footnote { display: block; color: #999; font-size: var(--fs-xs); line-height: 1.8; margin-top: 12px; }
.detail-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 17px; }
.detail-grid .card { height: fit-content; }
.next-step { background: #171717; color: #fff; border-radius: 10px; padding: 34px; margin-top: 15px; display: flex; justify-content: space-between; align-items: center; gap: 30px; }
.next-eyebrow { color: #9cbdf0; font-size: var(--fs-xs); letter-spacing: 1px; font-weight: var(--fw-bold); }
.next-step h2 { font-size: var(--fs-3xl); letter-spacing: -.6px; margin: 0 0 12px; }
.next-step p { color: #c5c5c5; font-size: var(--fs-sm); line-height: 1.8; max-width: 580px; }
.context-count { color: #9eb9d9; font-size: var(--fs-xs); }
.buttons { display: flex; flex-direction: column; gap: 10px; min-width: 238px; }
.buttons button { border: 1px solid; border-radius: 6px; padding: 15px 17px; font-size: var(--fs-sm); font-weight: var(--fw-bold); cursor: pointer; }
.edit-button { background: transparent; color: #fff; border-color: #666 !important; }
.interview-button { background: #fff; color: #111; border-color: #fff !important; }
.interview-button:hover { background: #e8eef9; }
.disclaimer { font-size: var(--fs-xs); line-height: 1.8; color: #888; padding: 0 2px; margin-top: 18px; }
@media(max-width:830px) { .detail-grid { grid-template-columns: 1fr; gap: 0; } .next-step { flex-direction: column; align-items: stretch; } .buttons { width: 100%; flex-direction: row; } .buttons button { flex:1; } }
@media(max-width:580px) { .topbar { padding: 0 16px; } .brand { font-size: var(--fs-lg); } .content { width: calc(100% - 26px); padding-top: 26px; } .headline { align-items: flex-start; flex-direction: column; } .target-strip { grid-template-columns: 1fr; padding: 20px; } .criteria-grid { grid-template-columns: 1fr; } .card { padding: 20px; } .next-step { padding: 22px; } .buttons { flex-direction: column; } }
</style>
