import male1 from '../assets/interviewers/male-1.webp'
import male2 from '../assets/interviewers/male-2.webp'
import male3 from '../assets/interviewers/male-3.webp'

import female1 from '../assets/interviewers/female-1.webp'
import female2 from '../assets/interviewers/female-2.webp'
import female3 from '../assets/interviewers/female-3.webp'

export const INTERVIEWERS = [
  {
    id: 'male-1',
    gender: 'male',
    name: 'AI 면접관 M1',
    subtitle: '차분한 검증형 면접관',
    image: male1
  },
  {
    id: 'male-2',
    gender: 'male',
    name: 'AI 면접관 M2',
    subtitle: '논리적 분석형 면접관',
    image: male2
  },
  {
    id: 'male-3',
    gender: 'male',
    name: 'AI 면접관 M3',
    subtitle: '신중한 실무형 면접관',
    image: male3
  },
  {
    id: 'female-1',
    gender: 'female',
    name: 'AI 면접관 F1',
    subtitle: '차분한 공감형 면접관',
    image: female1
  },
  {
    id: 'female-2',
    gender: 'female',
    name: 'AI 면접관 F2',
    subtitle: '날카로운 검토형 면접관',
    image: female2
  },
  {
    id: 'female-3',
    gender: 'female',
    name: 'AI 면접관 F3',
    subtitle: '정돈된 전략형 면접관',
    image: female3
  }
]

export function getRandomInterviewer(gender = '') {
  const pool = gender
    ? INTERVIEWERS.filter(item => item.gender === gender)
    : INTERVIEWERS

  if (pool.length === 0) return null

  const randomIndex = Math.floor(Math.random() * pool.length)
  return pool[randomIndex]
}