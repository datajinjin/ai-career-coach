
<script setup>
import { ref } from 'vue'
import AppButton from './common/AppButton.vue'
import AppNotice from './common/AppNotice.vue'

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

const company = ref(props.initialSettings.company || '')
const position = ref(props.initialSettings.position || '')
const personality = ref(
  props.initialSettings.personality || '차분한 분석형'
)

const localError = ref('')

function resetStatus() {
  localError.value = ''
  emit('clear-error')
}

function startInterview() {
  if (!company.value.trim() || !position.value.trim()) {
    localError.value = '지원 기업과 직무를 모두 입력해 주세요.'
    return
  }

  localError.value = ''

  emit('start', {
    company: company.value.trim(),
    position: position.value.trim(),
    personality: personality.value
  })
}
</script>

<template>
  <main class="main">

    <!-- 왼쪽 서비스 소개 -->
    <section class="intro">
      <h1>
        면접의 기준을<br>
        <em>새롭게</em>
      </h1>

      <p class="description">
        기업과 직무에 맞춘 AI 면접관과<br>
        실제처럼 대화하고 피드백을 받아 보세요.
      </p>

      <div class="features">
        <span>01 — 맞춤형 질문</span>
        <span>02 — AI 면접관</span>
        <span>03 — 심층 피드백</span>
      </div>
    </section>

    <!-- 오른쪽 면접 설정 카드 -->
    <section class="panel">

      <h2>면접을 준비해 볼까요?</h2>

      <p class="panel-desc">
        지원할 기업과 직무를 입력해 주세요.
      </p>

      <form @submit.prevent="startInterview">

        <label>지원 기업</label>
        <input
          v-model="company"
          type="text"
          maxlength="100"
          placeholder="예: 삼성전자"
          @input="resetStatus"
        />

        <label>지원 직무</label>
        <input
          v-model="position"
          type="text"
          maxlength="100"
          placeholder="예: 반도체 공정기술"
          @input="resetStatus"
        />

        <label>면접관 성격</label>
        <select
          v-model="personality"
          @change="resetStatus"
        >
          <option>차분한 분석형</option>
          <option>날카로운 검증형</option>
          <option>친절한 코칭형</option>
        </select>

        <div class="personality-hint">
          성격에 따라 질문 방식과 말투가 달라져요.
        </div>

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
          v-if="localError || errorMessage"
          tone="error"
          class="setup-error"
        >
          {{ localError || errorMessage }}
        </AppNotice>

      </form>

    </section>
  </main>
</template>

<style scoped>
/* 면접 설정 화면 (기존 interview.css에서 이 화면에 쓰이던 규칙만 옮김) */
.main {
  flex: 1;
  max-width: 1400px;
  width: 100%;
  margin: auto;
  padding: 90px 6%;
  display: grid;
  grid-template-columns: 1.2fr 1fr;
  align-items: center;
  gap: 8%;
}

.intro h1 {
  font-size: var(--fs-fluid-hero-xl);
  letter-spacing: -4px;
  line-height: 1.15;
  margin: 0 0 30px;
}

.intro h1 em {
  font-style: normal;
  color: var(--color-text-muted);
}

.description {
  color: var(--color-text-muted);
  font-size: var(--fs-lg);
  line-height: 2;
}

.features {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  margin-top: 55px;
  font-size: var(--fs-xs);
  color: var(--color-text-muted);
}

.panel {
  background: var(--color-surface);
  padding: 42px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
}

.panel h2 {
  margin: 0 0 12px;
  font-size: var(--fs-4xl);
  letter-spacing: -1px;
}

.panel-desc {
  margin: 0;
  font-size: var(--fs-md);
  color: var(--color-text-muted);
  line-height: 1.7;
}

form {
  display: flex;
  flex-direction: column;
  margin-top: 32px;
}

label {
  font-size: var(--fs-sm);
  font-weight: var(--fw-bold);
  margin-bottom: 10px;
}

input,
select {
  width: 100%;
  padding: 15px;
  border: 1px solid var(--color-border);
  background: var(--color-surface-muted);
  border-radius: var(--radius-md);
  margin-bottom: 24px;
  outline: none;
  color: var(--color-text);
}

input:focus,
select:focus {
  border-color: var(--color-border-emphasis);
}

input::placeholder {
  color: var(--color-text-placeholder);
}

.personality-hint {
  font-size: var(--fs-xs);
  color: var(--color-text-muted);
  margin: -12px 0 25px;
  line-height: 1.6;
}

.setup-error {
  margin-top: var(--space-3);
  padding: var(--space-4);
  background: var(--color-error-subtle);
  border-radius: var(--radius-md);
}

@media (max-width: 850px) {
  .main {
    grid-template-columns: 1fr;
    padding: 60px 6%;
    gap: 55px;
  }

  .intro h1 {
    letter-spacing: -2px;
  }

  .panel {
    padding: 28px;
  }
}
</style>
