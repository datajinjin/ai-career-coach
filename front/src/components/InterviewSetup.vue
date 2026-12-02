<script setup>
import { nextTick, reactive, ref, watch } from 'vue'
import AppButton from './common/AppButton.vue'
import AppNotice from './common/AppNotice.vue'
import { isDemoMode } from '../demo/demoMode.js'
import JobPostingPanel from './jobPosting/JobPostingPanel.vue'

const props = defineProps({
  loading: {
    type: Boolean,
    default: false
  },
  errorMessage: {
    type: String,
    default: ''
  },
  initialSettings: {
    type: Object,
    default: () => ({})
  }
})

const emit = defineEmits(['start', 'clear-error'])

// 데모 모드: 샘플 시나리오의 기업·직무·성격으로 고정합니다.
const demo = isDemoMode()

const company = ref(props.initialSettings.company || '')
const position = ref(props.initialSettings.position || '')
const personality = ref(
  props.initialSettings.personality || '차분한 분석형'
)

// 면접관 성격 (값은 서버의 성격 이름과 같습니다. 설명은 서버 프롬프트의 성격 정의를 옮긴 것)
// 채용공고 맞춤 질문(선택): 사용자가 확인·체크한 역량만 들어옵니다. 면접 설정(기업·직무·성격)과 따로 전달합니다.
const jobContext = ref(null)

const PERSONALITIES = [
  { value: '차분한 분석형', description: '침착하고 논리적으로 근거를 차분히 확인해요' },
  { value: '날카로운 검증형', description: '전문성과 근거를 엄격하게 살피되 예의를 지켜요' },
  { value: '친절한 코칭형', description: '따뜻하고 편안한 말투로 경험을 끌어내요' }
]

// 입력 칸별 오류 (자기소개서 작성 화면과 같은 방식)
const FIELD_IDS = { company: 'setup-company', position: 'setup-position' }
const fieldErrors = reactive({ company: '', position: '' })

function resetStatus() {
  emit('clear-error')
}

watch(company, () => { fieldErrors.company = ''; resetStatus() })
watch(position, () => { fieldErrors.position = ''; resetStatus() })
watch(personality, resetStatus)

function focusFirstError() {
  nextTick(() => {
    const key = Object.keys(FIELD_IDS).find(name => fieldErrors[name])
    const element = key && document.getElementById(FIELD_IDS[key])
    if (!element) return
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    element.scrollIntoView({ block: 'center', behavior: reducedMotion ? 'auto' : 'smooth' })
    element.focus({ preventScroll: true })
  })
}

function startInterview() {
  // 검증 규칙은 기존과 같습니다: 지원 기업과 직무 모두 필수
  fieldErrors.company = company.value.trim() ? '' : '지원 기업을 입력해 주세요.'
  fieldErrors.position = position.value.trim() ? '' : '지원 직무를 입력해 주세요.'
  if (fieldErrors.company || fieldErrors.position) {
    focusFirstError()
    return
  }

  emit('start', {
    company: company.value.trim(),
    position: position.value.trim(),
    personality: personality.value
  }, jobContext.value)
}
</script>

<template>
  <main class="main">

    <!-- 왼쪽 서비스 소개 -->
    <section class="intro" aria-labelledby="setup-intro-title">
      <h1 id="setup-intro-title">
        면접의 기준을<br>
        <em>새롭게</em>
      </h1>

      <p class="description">
        기업과 직무에 맞춘 AI 면접관과 실제처럼 대화하고 피드백을 받아 보세요.
      </p>

      <ol class="features">
        <li><span aria-hidden="true">1</span>맞춤형 질문</li>
        <li><span aria-hidden="true">2</span>AI 면접관</li>
        <li><span aria-hidden="true">3</span>심층 피드백</li>
      </ol>
    </section>

    <!-- 오른쪽 면접 설정 카드 -->
    <section class="panel" aria-labelledby="setup-panel-title">
      <h2 id="setup-panel-title">면접을 준비해 볼까요?</h2>
      <p class="panel-desc">지원할 기업과 직무를 입력해 주세요.</p>

      <form novalidate @submit.prevent="startInterview">
        <div class="field">
          <label :for="FIELD_IDS.company" class="field-label">지원 기업 <span class="field-badge">필수</span></label>
          <input
            :id="FIELD_IDS.company"
            v-model="company"
            type="text"
            maxlength="100"
            placeholder="예: 삼성전자"
            autocomplete="organization"
            :readonly="demo"
            aria-required="true"
            :aria-invalid="fieldErrors.company ? 'true' : undefined"
            :aria-describedby="fieldErrors.company ? `${FIELD_IDS.company}-error` : undefined"
          />
          <p v-if="fieldErrors.company" :id="`${FIELD_IDS.company}-error`" class="field-error">{{ fieldErrors.company }}</p>
        </div>

        <div class="field">
          <label :for="FIELD_IDS.position" class="field-label">지원 직무 <span class="field-badge">필수</span></label>
          <input
            :id="FIELD_IDS.position"
            v-model="position"
            type="text"
            maxlength="100"
            placeholder="예: 반도체 공정기술"
            :readonly="demo"
            aria-required="true"
            :aria-invalid="fieldErrors.position ? 'true' : undefined"
            :aria-describedby="fieldErrors.position ? `${FIELD_IDS.position}-error` : undefined"
          />
          <p v-if="fieldErrors.position" :id="`${FIELD_IDS.position}-error`" class="field-error">{{ fieldErrors.position }}</p>
        </div>

        <fieldset class="field personality" aria-describedby="setup-interviewer-note">
          <legend class="field-label">면접관 성격</legend>
          <div class="personality-options">
            <label
              v-for="option in PERSONALITIES"
              :key="option.value"
              :class="['personality-option', { selected: personality === option.value }]"
            >
              <input v-model="personality" type="radio" name="setup-personality" :value="option.value" :disabled="demo" />
              <span class="option-text">
                <strong>{{ option.value }}</strong>
                <small>{{ option.description }}</small>
              </span>
            </label>
          </div>
          <p id="setup-interviewer-note" class="field-help">
            면접관의 얼굴과 목소리(남·여)는 시작할 때 무작위로 정해져요. 이어서 하는 면접에서는 같은 면접관이 유지돼요.
          </p>
        </fieldset>

        <JobPostingPanel :company="company" :position="position" :disabled="loading" @change="value => { jobContext = value }" />

        <section v-if="demo" class="before-start" aria-labelledby="setup-before-start">
          <h3 id="setup-before-start">데모 면접 안내</h3>
          <ul>
            <li><strong>샘플로 진행</strong> 가상의 지원자 A의 샘플 답변으로 진행해요. 기업·직무·면접관 성격도 샘플로 고정돼요.</li>
            <li><strong>카메라·마이크·음성</strong> 데모에서는 쓰지 않아요. 리포트에서 샘플 자세·표정 지표를 볼 수 있어요.</li>
            <li><strong>전송 없음</strong> AI를 호출하지 않으며, 아무것도 이 브라우저 밖으로 전송되지 않아요.</li>
          </ul>
        </section>
        <section v-else class="before-start" aria-labelledby="setup-before-start">
          <h3 id="setup-before-start">시작 전에 확인해 주세요</h3>
          <ul>
            <li><strong>카메라(선택)</strong> 자세·표정 분석에만 쓰고, 영상은 저장하거나 전송하지 않아요.</li>
            <li><strong>마이크(선택)</strong> 말한 답변을 글자로 바꿔요. Chrome에서는 Google 음성 인식 서버가 처리해요.</li>
            <li><strong>답변 내용</strong> 질문과 피드백을 만들기 위해 OpenAI로 전송돼요.</li>
          </ul>
          <p>카메라·마이크 없이 키보드로도 진행할 수 있어요.</p>
        </section>

        <AppButton
          type="submit"
          size="lg"
          block
          justify="between"
          :loading="loading"
        >
          {{ loading
            ? '면접을 준비하고 있어요'
            : 'AI 면접 시작'
          }}
          <template #trailing>↗</template>
        </AppButton>

        <AppNotice
          v-if="errorMessage"
          tone="error"
          class="setup-error"
        >
          {{ errorMessage }}
        </AppNotice>

      </form>
    </section>
  </main>
</template>

<style scoped>
/* 면접 설정 화면 — 값은 global.css의 토큰만 사용합니다. */
.main {
  flex: 1;
  width: min(1200px, calc(100% - var(--space-12)));
  margin: 0 auto;
  padding: var(--space-12) 0 var(--space-16);
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 480px);
  align-items: start;
  gap: var(--space-12);
}

/* 소개 */
.intro { padding-top: var(--space-8); }
.intro h1 {
  margin: 0 0 var(--space-5);
  font-size: var(--fs-fluid-hero);
  font-weight: var(--fw-extrabold);
  letter-spacing: -.05em;
  line-height: 1.2;
  word-break: keep-all;
}
.intro h1 em {
  font-style: normal;
  color: var(--color-text-muted);
}
.description {
  max-width: 30em;
  margin: 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-fluid-lead);
  line-height: 1.8;
  word-break: keep-all;
}
.features {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin: var(--space-8) 0 0;
  padding: 0;
  list-style: none;
}
.features li {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-1) var(--space-3) var(--space-1) var(--space-1);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  background: var(--color-surface);
  color: var(--color-text-secondary);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
}
.features li span {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: var(--radius-circle);
  background: var(--color-brand-subtle);
  color: var(--color-brand);
  font-size: var(--fs-xs);
  font-weight: var(--fw-bold);
}

/* 설정 카드 */
.panel {
  padding: var(--space-8);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-md);
}
.panel h2 {
  margin: 0 0 var(--space-2);
  font-size: var(--fs-3xl);
  letter-spacing: -.8px;
}
.panel-desc {
  margin: 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-md);
  line-height: 1.7;
}
form {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  margin-top: var(--space-6);
}

/* 입력 칸 (자기소개서 작성 화면과 같은 규칙) */
.field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
.field-label {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  padding: 0;
  color: var(--color-text);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
}
.field-badge {
  padding: 0 var(--space-2);
  border-radius: var(--radius-pill);
  background: var(--color-brand-subtle);
  color: var(--color-brand-hover);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-bold);
  line-height: 1.8;
}
input[type='text'] {
  width: 100%;
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  font-size: var(--fs-md);
  line-height: 1.8;
  transition: border-color .15s ease, box-shadow .15s ease;
}
input[type='text']:hover { border-color: var(--color-text-placeholder); }
input[type='text']:focus {
  outline: none;
  border-color: var(--color-brand);
  box-shadow: var(--focus-ring);
}
input[type='text']::placeholder { color: var(--color-text-placeholder); }
input[aria-invalid='true'] { border-color: var(--color-error); }
.field-error,
.field-help {
  margin: 0;
  font-size: var(--fs-xs);
  line-height: 1.7;
}
.field-error { color: var(--color-error); font-weight: var(--fw-semibold); }
.field-help { color: var(--color-text-muted); word-break: keep-all; }

/* 면접관 성격 */
.personality-options {
  display: grid;
  gap: var(--space-2);
}
.personality-option {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  cursor: pointer;
  transition: border-color .15s ease, background-color .15s ease;
}
.personality-option:hover { border-color: var(--color-text-placeholder); }
.personality-option.selected {
  border-color: var(--color-brand);
  background: var(--color-brand-subtle);
}
.personality-option:focus-within { box-shadow: var(--focus-ring); }
.personality-option input {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  margin: 3px 0 0;
  accent-color: var(--color-brand);
}
.personality-option input:focus { outline: none; }
.option-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.option-text strong { font-size: var(--fs-md); }
.option-text small {
  color: var(--color-text-secondary);
  font-size: var(--fs-xs);
  line-height: 1.6;
  word-break: keep-all;
}

/* 시작 전 안내 */
.before-start {
  padding: var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-surface-muted);
}
.before-start h3 {
  margin: 0 0 var(--space-2);
  font-size: var(--fs-sm);
}
.before-start ul {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
.before-start li,
.before-start p {
  color: var(--color-text-secondary);
  font-size: var(--fs-xs);
  line-height: 1.7;
  word-break: keep-all;
}
.before-start li strong {
  margin-right: var(--space-1);
  color: var(--color-text);
}
.before-start p { margin: var(--space-2) 0 0; }

.setup-error {
  padding: var(--space-3) var(--space-4);
  background: var(--color-error-subtle);
  border-radius: var(--radius-md);
}

/* 태블릿·모바일: 소개를 위로 짧게, 폼을 바로 아래에 */
@media (max-width: 900px) {
  .main {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-6);
    padding-top: var(--space-8);
  }
  .intro { padding-top: 0; }
  .intro h1 { font-size: var(--fs-fluid-title); margin-bottom: var(--space-3); }
  .intro h1 br { display: none; }
  .intro h1 em { margin-left: .25em; }
  .features { margin-top: var(--space-4); }
}

@media (max-width: 520px) {
  .main { width: calc(100% - var(--space-6)); padding: var(--space-6) 0 var(--space-12); }
  .panel { padding: var(--space-5); }
  .features { display: none; }
}

@media (prefers-reduced-motion: reduce) {
  input[type='text'],
  .personality-option { transition: none; }
}
</style>
