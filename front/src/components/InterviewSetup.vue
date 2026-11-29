
<script setup>
import { ref } from 'vue'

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

        <button
          class="primary-button"
          type="submit"
          :disabled="loading"
        >
          <span>
            {{ loading
              ? '면접을 준비하고 있어요'
              : 'AI 면접 시작'
            }}
          </span>

          <span v-if="!loading">↗</span>
          <span v-else class="spinner"></span>
        </button>

        <p
          v-if="localError || errorMessage"
          class="error"
        >
          {{ localError || errorMessage }}
        </p>

      </form>

    </section>
  </main>
</template>
