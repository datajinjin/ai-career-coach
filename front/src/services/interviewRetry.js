/*
 * 재도전 기록 저장·복원
 *
 * - 저장: localStorage 'interview_ai_retry_v1' (데모 모드에서는 데모 전용 공간)
 * - 같은 면접(종합 피드백·1회차 평가와 같은 서명)이고 루브릭 버전이 같을 때만 복원합니다.
 * - 면접 기록·종합 피드백·1회차 평가 저장본은 건드리지 않습니다.
 */
import rubric from '../data/interviewRubric.json'
import { appLocalStorage } from './appStorage.js'
import { createFeedbackSignature } from './interviewDraft.js'
import { addAttempt, attemptsFor, emptyRetryStore, isValidRetryStore } from './retryStore.mjs'
import { compareAttempts, deltaLabel, CHANGE_LABEL, SMALL_CHANGE_POINTS } from './retryCompare.mjs'
import { scoreQuestion } from './evaluationScore.mjs'

export const RETRY_STORAGE_KEY = 'interview_ai_retry_v1'

export function loadRetries(settings, history) {
  const signature = createFeedbackSignature(settings, history)
  if (!signature) return null
  try {
    const raw = appLocalStorage().getItem(RETRY_STORAGE_KEY)
    const store = raw ? JSON.parse(raw) : null
    return isValidRetryStore(store, signature, rubric.version) ? store : emptyRetryStore(signature, rubric.version)
  } catch (error) {
    console.error('재도전 기록 복원 오류:', error)
    return emptyRetryStore(signature, rubric.version)
  }
}

// 새 회차를 저장하고 갱신된 기록을 돌려줍니다. 한도 초과·저장 실패면 null.
export function saveRetryAttempt(store, number, answer, item) {
  const next = addAttempt(store, number, answer, item)
  if (!next) return null
  try {
    appLocalStorage().setItem(RETRY_STORAGE_KEY, JSON.stringify(next))
  } catch (error) {
    console.error('재도전 기록 저장 오류:', error)
    // 저장하지 못해도 이번 화면에서는 결과를 보여 줍니다.
  }
  return next
}

// 다운로드 리포트의 "재도전 기록" 섹션 줄 (재도전이 있을 때만 사용)
export function retryReportLines(store, evaluation, history) {
  const lines = []
  const numbers = Object.keys(store?.questions || {}).map(Number).sort((a, b) => a - b)
  for (const number of numbers) {
    const first = evaluation?.items?.find(item => item.number === number)
    const record = history.find((item, index) => (Number.isInteger(item.number) ? item.number : index + 1) === number)
    if (!first || first.status !== 'done') continue
    const firstScore = scoreQuestion(first, rubric)
    lines.push(`QUESTION ${String(number).padStart(2, '0')}${record?.stage ? ` · ${record.stage}` : ''}`)
    lines.push(`1회차: ${firstScore.points} / ${firstScore.max}`)
    for (const attempt of attemptsFor(store, number)) {
      const comparison = compareAttempts(first, attempt.item, rubric)
      lines.push(`${attempt.attempt}회차: ${comparison.second.points} / ${comparison.second.max} (1회차 대비 ${deltaLabel(comparison)})`)
      for (const row of comparison.criteria) {
        if (row.change === 'na') continue
        lines.push(`  - ${row.name}: ${row.from} → ${row.to} (${CHANGE_LABEL[row.change].text}${row.levelOnly ? ', 판정만 달라짐' : ''})`)
      }
      lines.push(`  [${attempt.attempt}회차 답변]`)
      lines.push(`  ${attempt.answer}`)
    }
    lines.push('')
    lines.push('----------------------------------------')
    lines.push('')
  }
  if (lines.length) {
    lines.push(`※ 문항 점수 차이가 ±${SMALL_CHANGE_POINTS}점 이하이면 "변화 작음"으로 표시합니다. 이 기준은 통계적으로 계산한 오차 범위가 아니라 이 서비스가 정한 제안값입니다.`)
    lines.push('※ 기준 충족도 총점은 1회차 답변 기준입니다.')
  }
  return lines
}
