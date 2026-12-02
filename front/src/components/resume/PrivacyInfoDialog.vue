<script setup>
// 개인정보 처리 안내 (자기소개서 작성·근거 평가 화면의 "자세히 보기")
// 이 서비스의 코드에서 확인한 사실만 적습니다. 외부 서비스(OpenAI)의 보관 방식은 단정하지 않습니다.
import AppInfoDialog from '../common/AppInfoDialog.vue'
import { isDemoMode } from '../../demo/demoMode.js'

defineProps({
  open: { type: Boolean, default: false },
  id: { type: String, default: 'privacy-info' }
})
const emit = defineEmits(['close'])
const demo = isDemoMode()
</script>

<template>
  <AppInfoDialog :open="open" :id="id" title="입력 내용은 이렇게 처리돼요" @close="emit('close')">
    <template v-if="demo">
      <h3 class="section-title">데모 모드</h3>
      <ul class="plain-list">
        <li>데모에서는 입력 내용이 어디로도 전송되지 않아요. AI를 호출하지 않고, 미리 준비한 샘플 결과를 브라우저 안에서 보여 드려요.</li>
        <li>데모 기록은 이 탭의 세션 저장소(sessionStorage)에만 저장돼요. 탭을 닫으면 브라우저가 지워요.</li>
      </ul>
      <h3 class="section-title">실제 모드에서는</h3>
      <ul class="plain-list">
        <li>AI 분석·근거 평가·AI 첨삭을 위해 지원 기업·직무와 선택한 문항의 질문·답변이 이 서비스의 서버를 거쳐 외부 AI 서비스(OpenAI)로 전송돼요.</li>
        <li>면접 설정에 채용공고를 넣으면, 역량 분석과 질문 생성을 위해 공고 원문과 확정한 역량이 같은 경로로 전송돼요.</li>
        <li>작성 내용과 결과는 사용하는 브라우저의 저장소(localStorage)에 저장되고, 작성 화면의 "초안 전체 삭제"로 지울 수 있어요.</li>
      </ul>
    </template>

    <template v-else>
      <h3 class="section-title">전송하는 내용</h3>
      <ul class="plain-list">
        <li>AI 분석·근거 평가·AI 첨삭을 누르면 지원 기업, 지원 직무, 선택한 문항의 질문과 답변이 전송돼요. 첨삭에서 글자 수 제한을 입력했다면 그 값도 함께 전송돼요.</li>
        <li>이 자기소개서로 면접 연습을 시작하면, 질문을 만들기 위해 작성한 문항 중 최대 5개(문항당 질문 500자·답변 1,600자까지)가 함께 전송돼요.</li>
        <li>면접 설정에서 채용공고의 핵심 역량을 뽑으면 지원 기업·직무와 공고 원문이 전송돼요. AI에게 하는 지시처럼 보여 분석에서 뺀 문장은 보내지 않아요.</li>
        <li>역량을 확인하고 "이 역량으로 면접 질문 만들기"를 체크하면, 면접 질문과 답변 평가를 만들 때 확정한 역량의 이름·설명·공고 인용이 함께 전송돼요. 공고 원문은 다시 보내지 않아요.</li>
      </ul>

      <h3 class="section-title">전송 대상과 목적</h3>
      <ul class="plain-list">
        <li>이 서비스의 서버를 거쳐 외부 AI 서비스(OpenAI)의 API로 전달돼요.</li>
        <li>분석·근거 평가·첨삭 결과와 면접 질문을 만들기 위해서만 보내요.</li>
        <li>요청할 때 응답을 OpenAI 쪽에 보관해 두는 선택 기능(store)은 끄고 보내요. OpenAI에 전달된 뒤의 처리와 보관에는 외부 서비스의 정책이 적용돼요.</li>
      </ul>

      <h3 class="section-title">저장 위치</h3>
      <ul class="plain-list">
        <li>작성 중인 초안, 근거 평가 결과, 첨삭 반영 전 원래 답변(되돌리기용)은 지금 사용하는 브라우저의 저장소(localStorage)에 저장돼요.</li>
        <li>붙여 넣은 채용공고와 뽑은 역량, 면접에 반영한 역량과 질문 근거도 이 브라우저의 저장소에 저장돼요.</li>
        <li>이 서비스의 서버 코드에는 입력 내용을 파일이나 데이터베이스에 기록하는 기능이 없어요. 서버가 실행되는 환경의 기록 방식은 이 안내에서 확인할 수 없어요.</li>
      </ul>

      <h3 class="section-title">삭제 방법</h3>
      <ul class="plain-list">
        <li>작성 화면의 "초안 전체 삭제"를 누르면 이 브라우저에 저장된 초안, 근거 평가 결과, 되돌리기 보관본이 지워져요.</li>
        <li>"문항 삭제"를 누르면 그 문항의 근거 평가 결과도 지워져요. 브라우저의 사이트 데이터 삭제로도 지울 수 있어요.</li>
        <li>면접 설정의 "공고 지우기"를 누르면 이 브라우저에 저장된 채용공고와 뽑은 역량이 지워져요. 면접 기록을 지우면 그 면접에 반영한 역량과 질문 근거도 지워져요.</li>
        <li>이미 외부 AI 서비스로 전송된 내용은 이 화면에서 지울 수 없어요.</li>
      </ul>
    </template>

    <h3 class="section-title">베타 안내</h3>
    <ul class="plain-list">
      <li>이 서비스는 연습용 베타 서비스예요. 이 안내는 현재 코드 기준이며, 기능이 바뀌면 함께 바뀔 수 있어요.</li>
      <li>자기소개서 근거 평가 기준은 베타 기준(외부 검토 전)이에요.</li>
    </ul>
  </AppInfoDialog>
</template>

<style scoped>
.section-title { margin: var(--space-5) 0 var(--space-2); font-size: var(--fs-base); }
.section-title:first-child { margin-top: var(--space-2); }
.plain-list { display: grid; gap: var(--space-1); margin: 0; padding-left: var(--space-5); }
.plain-list li { color: var(--color-text-secondary); font-size: var(--fs-md); line-height: 1.7; word-break: keep-all; }
</style>
