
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
      <div class="eyebrow">
        THE NEXT GENERATION INTERVIEW
      </div>

      <h1>
        면접의 기준을<br>
        <em>새롭게</em>
      </h1>

      <p class="description">
        원하는 기업과 직무에 맞춰 설계된 AI 면접관<br>
        실제 면접처럼 대화하고<br>
        객관적인 피드백을 경험하세요
      </p>

      <div class="features">
        <span>01 — 맞춤형 질문</span>
        <span>02 — AI 면접관</span>
        <span>03 — 심층 피드백</span>
      </div>
    </section>

    <!-- 오른쪽 면접 설정 카드 -->
    <section class="panel">

      <div class="panel-top">
        <span>INTERVIEW SETUP</span>
        <span>01 / 03</span>
      </div>

      <h2>면접을 준비해 볼까요?</h2>

      <p class="panel-desc">
        목표 기업과 직무를 설정하고<br>
        나만의 AI 면접관을 만나보세요.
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

        <label>지원 직무 / 부서</label>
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
          면접관 성격에 따라 질문 방식과
          대화 스타일이 달라집니다.
        </div>

        <button
          class="primary-button"
          type="submit"
          :disabled="loading"
        >
          <span>
            {{ loading
              ? 'AI 면접을 준비하고 있습니다...'
              : 'AI 면접 시작하기'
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

      <div class="panel-footer">
        PERSONALIZED INTERVIEW EXPERIENCE
      </div>

    </section>
  </main>
</template>
