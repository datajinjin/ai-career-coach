// 루브릭 수준별 표시 이름과 스타일 클래스 (색은 global.css의 기존 토큰만 사용)
export const LEVEL_CLASS = {
  좋음: 'level-good',
  보통: 'level-fair',
  '보완 필요': 'level-weak',
  '판단 보류': 'level-undetermined',
  '해당 없음': 'level-na'
}

export const STAR_LABELS = { situation: '상황', task: '과제', action: '행동', result: '결과' }
export const STAR_CLASS = { 있음: 'level-good', 부족: 'level-fair', 없음: 'level-weak' }

export const pad = number => String(number).padStart(2, '0')
