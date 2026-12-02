/*
 * 채용공고 맞춤 질문: 화면용 정리·검사 (저장소·네트워크 접근 없음, Node 테스트에서도 사용)
 *
 * - 역량은 AI가 뽑은 것(source: 'posting', 공고 인용 있음)과 사용자가 직접 넣은 것(source: 'user', 인용 없음)이 있습니다.
 * - 사용자가 "이 역량으로 면접 질문 만들기"를 체크해야만 면접에 반영합니다(자동 확정 없음).
 * - 면접에 보내는 jobContext에는 공고 원문을 넣지 않고, 확정한 역량의 이름·설명·공고 인용만 넣습니다.
 */
import { textHash } from './textHash.mjs'

// 지시문 방어의 한계 (설정 화면·신뢰성 패널에 같은 문장으로 표시)
export const DEFENSE_NOTE = '지시문 방어는 여러 겹으로 위험을 줄이지만 완전하지 않아요.'

export const POSTING_LIMITS = { min: 100, max: 6000 }
export const NAME_MAX = 30
export const DESCRIPTION_MAX = 80
export const MAX_TOTAL_COMPETENCIES = 5
// 공고를 반영하는 면접 단계 (서버의 JOB_POSTING_STAGES와 같음)
export const JOB_POSTING_STAGES = ['직무 전문성', '전문성 심화 1', '입사 후 목표']

const clean = (value, max) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '')

// 분석 결과가 지금 공고(앞뒤 공백 제외)에 대한 것인지
export function analysisMatchesPosting(analysis, posting) {
  const text = typeof posting === 'string' ? posting.trim() : ''
  return Boolean(analysis && analysis.postingLength === text.length && analysis.postingHash === textHash(text))
}

// 분석 결과 → 편집용 역량 목록 (원래 이름·설명을 함께 보관해 "수정함" 표시)
export function editableCompetencies(analysis) {
  return (analysis?.competencies || []).map(c => ({
    id: c.id,
    name: c.name,
    description: c.description || '',
    source: 'posting',
    evidence: (c.evidence || []).map(e => ({ text: e.text, start: e.start, end: e.end })),
    original: { name: c.name, description: c.description || '' }
  }))
}

export function isEdited(competency) {
  return competency.source === 'posting' && Boolean(competency.original) &&
    (clean(competency.name, NAME_MAX) !== competency.original.name || clean(competency.description, DESCRIPTION_MAX) !== competency.original.description)
}

export function nextUserId(list) {
  for (let n = 1; n <= 9; n++) if (!list.some(c => c.id === `u${n}`)) return `u${n}`
  return null
}

export function canAddCompetency(list) {
  return list.length < MAX_TOTAL_COMPETENCIES && nextUserId(list) !== null
}

// 면접에 보낼 jobContext. 이름이 빈 역량은 빼고, 남은 게 없으면 null.
export function buildJobContext(list) {
  const competencies = (list || [])
    .map(c => ({
      id: c.id,
      name: clean(c.name, NAME_MAX),
      description: clean(c.description, DESCRIPTION_MAX),
      source: c.source === 'user' ? 'user' : 'posting',
      evidence: c.source === 'user' ? [] : (c.evidence || []).map(e => ({ text: e.text, start: e.start, end: e.end }))
    }))
    .filter(c => c.name && /^[cu][1-9]$/.test(c.id) && (c.source === 'user' || c.evidence.length))
    .slice(0, MAX_TOTAL_COMPETENCIES)
  return competencies.length ? { competencies } : null
}

// 공고 원문에 근거 표시용 구간 [{ text, start, end, label }] (위치 순, 번호는 화면에서)
export function evidenceRanges(posting, list) {
  const text = typeof posting === 'string' ? posting.trim() : ''
  const ranges = []
  for (const c of list || []) {
    for (const e of c.evidence || []) {
      if (text.slice(e.start, e.end) === e.text && !ranges.some(r => r.start === e.start && r.end === e.end)) ranges.push({ text: e.text, start: e.start, end: e.end, competencyId: c.id })
    }
  }
  return ranges.sort((a, b) => a.start - b.start)
}
