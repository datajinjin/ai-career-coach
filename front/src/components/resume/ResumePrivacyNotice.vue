<script setup>
// 개인정보 한 줄 안내 + "자세히 보기" + 전화번호·이메일·주민등록번호 형태 경고
// 형태 감지는 브라우저 안에서만 하고(서버로 보내지 않음), 입력을 막지 않습니다.
import { computed, ref } from 'vue'
import PrivacyInfoDialog from './PrivacyInfoDialog.vue'
import { isDemoMode } from '../../demo/demoMode.js'
import { detectPersonalInfo, personalInfoMessage } from '../../services/piiDetect.mjs'

const props = defineProps({
  // 무엇을 위해 전송하는지 (예: '분석과 평가', '첨삭', '평가')
  purpose: { type: String, default: '평가' },
  // 개인정보 형태를 확인할 글 (비우면 경고를 표시하지 않음)
  texts: { type: Array, default: () => [] },
  id: { type: String, required: true },
  // 'resume'(자기소개서 입력) 또는 'posting'(채용공고 입력)
  variant: { type: String, default: 'resume' }
})

const demo = isDemoMode()
const open = ref(false)
const lead = computed(() => (props.variant === 'posting'
  ? '공고 외에 이름·연락처 등 개인정보는 넣지 마세요.'
  : '이름·연락처·주소 등 개인정보는 빼고 입력해 주세요.'))
// 받침이 있으면 '을', 없으면 '를' (예: 첨삭을, 질문 생성을, 평가를)
const objectParticle = word => {
  const code = (word || '').trim().slice(-1).charCodeAt(0) - 0xac00
  return code >= 0 && code <= 11171 && code % 28 !== 0 ? '을' : '를'
}
const line = computed(() => (demo
  ? `${lead.value} 데모에서는 어디로도 전송되지 않아요.`
  : `${lead.value} ${props.purpose}${objectParticle(props.purpose)} 위해 입력 내용이 외부 AI 서비스(OpenAI)로 전송돼요.`))
const warning = computed(() => personalInfoMessage(detectPersonalInfo(...props.texts), props.variant === 'posting' ? 'posting' : 'default'))
</script>

<template>
  <div class="privacy">
    <p :id="`${id}-line`" class="privacy-line">
      {{ line }}
      <button type="button" class="privacy-more" aria-haspopup="dialog" @click="open = true">자세히 보기</button>
    </p>
    <p class="privacy-warning-slot" role="status" aria-live="polite">
      <span v-if="warning" class="privacy-warning"><span aria-hidden="true">! </span>{{ warning }}</span>
    </p>
    <PrivacyInfoDialog :open="open" :id="`${id}-dialog`" @close="open = false" />
  </div>
</template>

<style scoped>
.privacy { margin-top: var(--space-2); }
.privacy-line {
  margin: 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-sm);
  line-height: 1.7;
  word-break: keep-all;
}
.privacy-more {
  margin-left: var(--space-1);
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
.privacy-more:hover { color: var(--color-brand-hover); }
.privacy-more:focus-visible { outline: none; border-radius: var(--radius-sm); box-shadow: var(--focus-ring); }
.privacy-warning-slot { margin: 0; }
.privacy-warning {
  display: block;
  margin-top: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-warning-subtle);
  color: var(--color-warning);
  font-size: var(--fs-sm);
  font-weight: var(--fw-bold);
  line-height: 1.6;
  word-break: keep-all;
}
</style>
