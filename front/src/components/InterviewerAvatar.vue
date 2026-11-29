<script setup>
import { computed } from 'vue'
import UserCamera from './UserCamera.vue'

// 기존 InterviewRoom.vue의 속성명을 유지해 연결 오류를 방지합니다.
// speaking은 안내 문구에만 사용하며 사진은 전혀 움직이지 않습니다.
const props = defineProps({
  interviewer: {
    type: Object,
    required: true
  },
  speaking: {
    type: Boolean,
    default: false
  },
  mouthLevel: {
    type: Number,
    default: 0
  }
})

// 기존 면접관 데이터의 사진 경로를 그대로 사용합니다.
const photoSrc = computed(() => {
  const interviewer = props.interviewer || {}
  const imageKeys = [
    'image', 'imageUrl', 'imageSrc', 'src',
    'photo', 'photoUrl', 'photoSrc',
    'portrait', 'avatar', 'imagePath', 'url', 'imageFile'
  ]

  for (const key of imageKeys) {
    const value = interviewer[key]
    if (typeof value === 'string' && value.trim()) return value
    if (value && typeof value.src === 'string') return value.src
  }

  return ''
})
</script>

<template>
  <div class="interviewer-avatar-static">
    <!-- 왼쪽: 움직임 없는 AI 면접관 사진 -->
    <div class="interviewer-column">
      <div class="photo-frame">
        <img
          v-if="photoSrc"
          class="interviewer-photo"
          :src="photoSrc"
          alt="AI 면접관 사진"
          draggable="false"
        />
        <div v-else class="photo-placeholder">
          면접관 사진 경로를 확인해 주세요
        </div>
        <span class="photo-badge">AI GENERATED INTERVIEWER</span>
      </div>

      <div class="avatar-status" role="status">
        <span class="status-dot"></span>
        <span>
          {{ speaking
            ? 'AI 면접관이 질문하고 있습니다'
            : 'AI 면접관이 답변을 기다리고 있습니다' }}
        </span>
      </div>
    </div>

    <!-- 오른쪽: 기존 사용자 카메라 + 얼굴·자세 분석 유지 -->
    <div class="camera-column">
      <UserCamera />
    </div>
  </div>
</template>

<style scoped>
.interviewer-avatar-static {
  display: grid;
  grid-template-columns: minmax(0, 320px) minmax(0, 360px);
  justify-content: center;
  align-items: start;
  gap: 25px;
  width: 100%;
  max-width: 725px;
  margin: 0 auto;
  color: #fff;
}

.interviewer-column,
.camera-column {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 0;
}

.photo-frame {
  position: relative;
  width: 290px;
  max-width: 100%;
  height: 360px;
  overflow: hidden;
  background: #161616;
  border: 1px solid #666;
  border-radius: 14px;
  box-sizing: border-box;
}

/* 고정 사진만 표시: 눈·입 애니메이션/캔버스 없음 */
.interviewer-photo {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  user-select: none;
}

.photo-placeholder {
  display: grid;
  place-items: center;
  height: 100%;
  padding: 20px;
  box-sizing: border-box;
  color: #bbb;
  text-align: center;
  font-size: 12px;
}

.photo-badge {
  position: absolute;
  top: 12px;
  left: 12px;
  padding: 7px 9px;
  border-radius: 3px;
  background: rgba(0, 0, 0, .58);
  color: #fff;
  font-size: 8px;
  font-weight: 700;
  letter-spacing: .7px;
  pointer-events: none;
}

.avatar-status {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  width: 290px;
  max-width: 100%;
  margin-top: 14px;
  color: #ddd;
  font-size: 11px;
  text-align: center;
}

.status-dot {
  flex-shrink: 0;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #aaa;
}

@media (max-width: 760px) {
  .interviewer-avatar-static {
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
    gap: 22px;
  }

  .photo-frame {
    width: 250px;
    height: 320px;
  }

  .avatar-status {
    width: 250px;
  }
}
</style>
