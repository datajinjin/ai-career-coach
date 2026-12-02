/*
 * 면접 답변 루브릭 평가: 요청·저장·복원
 *
 * - 요청: POST /api/interview/evaluate (데모 모드에서는 apiFetch가 샘플 응답기로 보냄)
 * - 저장: localStorage 'interview_ai_evaluation_v1' (데모 모드에서는 데모 전용 공간)
 *   종합 피드백과 같은 서명 규칙으로, 같은 면접(설정 + 기록)일 때만 복원합니다.
 * - 루브릭 버전이 바뀐 저장본은 쓰지 않고 다시 평가합니다.
 */
import rubric from '../data/interviewRubric.json'
import { apiFetch } from './apiFetch.js'
import { appLocalStorage } from './appStorage.js'
import { API_BASE_URL } from './interviewApi.js'
import { createFeedbackSignature } from './interviewDraft.js'
import { evidenceMatches, scoreQuestion, scoreTotal } from './evaluationScore.mjs'

export const EVALUATION_STORAGE_KEY = 'interview_ai_evaluation_v1'
export { rubric }

const REQUEST_TIMEOUT_MS = 90000
const LEVELS = ['좋음', '보통', '보완 필요', '판단 보류', '해당 없음']

// 평가 요청 결과: { status: 'ok', evaluation } | { status: 'unavailable' } | { status: 'error', message }
// jobContext(선택): 확정한 채용공고 역량. 있으면 문항마다 연결된 역량(linkedCompetency)을 함께 받습니다(판정 기준은 그대로).
export async function requestEvaluation(settings, history, numbers = null, jobContext = null) {
  const items = history
    .map((item, index) => ({
      number: Number.isInteger(item.number) ? item.number : index + 1,
      stage: typeof item.stage === 'string' ? item.stage : '',
      question: item.question,
      answer: item.answer
    }))
    .filter(item => !numbers || numbers.includes(item.number))

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const response = await apiFetch(`${API_BASE_URL}/api/interview/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...settings, items, ...(jobContext ? { jobContext } : {}) }),
      signal: controller.signal
    })
    // 평가 API가 없는 서버(이전 버전)면 조용히 기존 화면을 유지합니다.
    if (response.status === 404) return { status: 'unavailable' }
    let data = null
    try {
      data = await response.json()
    } catch {
      data = null
    }
    if (response.ok && data?.success && isValidEvaluation(data.evaluation)) {
      return { status: 'ok', evaluation: data.evaluation }
    }
    if (response.ok) return { status: 'unavailable' }
    return { status: 'error', message: data?.message || '답변 평가를 만들지 못했어요. 잠시 후 다시 시도해 주세요.' }
  } catch (error) {
    if (error?.name === 'AbortError') {
      return { status: 'error', message: '평가 응답이 늦어지고 있어요. 잠시 후 다시 시도해 주세요.' }
    }
    return { status: 'error', message: '서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.' }
  } finally {
    clearTimeout(timer)
  }
}

function isValidItem(item) {
  if (!item || typeof item !== 'object' || !Number.isInteger(item.number)) return false
  if (item.status === 'failed') return true
  if (item.status !== 'done') return false
  if (item.excluded) return true
  return Array.isArray(item.criteria) && item.criteria.every(criterion =>
    criterion &&
    typeof criterion.id === 'string' &&
    LEVELS.includes(criterion.level) &&
    Array.isArray(criterion.evidence)
  )
}

export function isValidEvaluation(evaluation) {
  return Boolean(
    evaluation &&
    evaluation.version === 1 &&
    evaluation.rubricVersion === rubric.version &&
    Array.isArray(evaluation.items) &&
    evaluation.items.length > 0 &&
    evaluation.items.every(isValidItem)
  )
}

// 일부 문항을 다시 평가한 결과를 기존 평가에 합칩니다.
export function mergeEvaluation(base, update) {
  if (!base) return update
  const byNumber = new Map(base.items.map(item => [item.number, item]))
  for (const item of update.items) byNumber.set(item.number, item)
  return { ...base, items: [...byNumber.values()].sort((a, b) => a.number - b.number) }
}

export function saveEvaluation(settings, history, evaluation) {
  try {
    const signature = createFeedbackSignature(settings, history)
    if (!signature || !isValidEvaluation(evaluation)) return false
    appLocalStorage().setItem(EVALUATION_STORAGE_KEY, JSON.stringify({
      version: 1,
      savedAt: new Date().toISOString(),
      signature,
      evaluation
    }))
    return true
  } catch (error) {
    console.error('평가 저장 오류:', error)
    return false
  }
}

export function loadEvaluation(settings, history) {
  try {
    const signature = createFeedbackSignature(settings, history)
    if (!signature) return null
    const raw = appLocalStorage().getItem(EVALUATION_STORAGE_KEY)
    if (!raw) return null
    const record = JSON.parse(raw)
    if (record?.version !== 1 || record.signature !== signature || !isValidEvaluation(record.evaluation)) return null
    return record.evaluation
  } catch (error) {
    console.error('평가 복원 오류:', error)
    return null
  }
}

// 다운로드 리포트의 "문항별 루브릭 평가" 섹션 줄 (평가가 있을 때만 사용)
const pad2 = number => String(number).padStart(2, '0')
export function evaluationReportLines(evaluation, history) {
  const lines = []
  const total = scoreTotal(evaluation.items, rubric)
  const nameOf = id => rubric.criteria.find(item => item.id === id)?.name || id
  const recordOf = number => history.find((item, index) => (Number.isInteger(item.number) ? item.number : index + 1) === number)
  lines.push(`기준 충족도: ${total.score ?? '—'} / 100`)
  lines.push(`기준: ${rubric.status} · 버전 ${rubric.version}`)
  lines.push(`계산: ${rubric.scoreFormula.total}`)
  lines.push(`판정된 기준 ${total.judged}개${total.undetermined ? ` · 판단 보류 ${total.undetermined}개 제외` : ''}`)
  lines.push('')
  for (const item of evaluation.items) {
    const record = recordOf(item.number)
    lines.push(`QUESTION ${pad2(item.number)}${record?.stage ? ` · ${record.stage}` : ''}`)
    if (item.status === 'failed') {
      lines.push('평가를 만들지 못했어요.')
    } else if (item.excluded) {
      lines.push('평가 제외 (긴장을 푸는 질문)')
    } else {
      const score = scoreQuestion(item, rubric)
      lines.push(`문항 점수: ${score.points} / ${score.max}`)
      for (const criterion of item.criteria) {
        if (criterion.level === '해당 없음') continue
        lines.push(`- ${nameOf(criterion.id)}: ${criterion.level}${criterion.reason ? ` — ${criterion.reason}` : ''}`)
        for (const evidence of criterion.evidence || []) {
          if (evidenceMatches(record?.answer || '', evidence)) lines.push(`    근거: "${evidence.text}"`)
        }
        if (criterion.missing?.length) lines.push(`    빠진 요소: ${criterion.missing.join(', ')}`)
        if (criterion.nextStep) lines.push(`    한 단계 올리려면: ${criterion.nextStep}`)
      }
      if (item.star) {
        const star = ['situation', 'task', 'action', 'result'].map(key => `${{ situation: '상황', task: '과제', action: '행동', result: '결과' }[key]} ${item.star[key]?.state || '없음'}`)
        lines.push(`STAR 점검: ${star.join(' · ')}`)
      }
      if (item.oneFix) lines.push(`먼저 고칠 한 가지: ${item.oneFix}`)
      if (item.rewriteTemplate) lines.push(`고쳐 말해 보기: ${item.rewriteTemplate}  ([ ] 칸은 직접 겪은 사실로만 채우세요)`)
    }
    lines.push('')
    lines.push('----------------------------------------')
    lines.push('')
  }
  lines.push('※ 연습용 지표이며 합격 가능성과 관계없습니다. 근거는 답변 원문과 대조해 확인된 문장만 표시했습니다.')
  return lines
}
