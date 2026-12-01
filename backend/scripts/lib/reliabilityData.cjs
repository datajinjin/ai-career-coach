'use strict'

/*
 * 평가 신뢰성 화면 데이터 만들기 (파일·네트워크 접근 없음, 테스트에서 그대로 씀)
 *
 * 측정 요약(eval/results/summary-<target>-latest.json)
 *   → publishSummary(): 화면에 필요한 필드만 남긴 게시본 (eval/published/<target>.json, 커밋)
 *   → buildFrontData(): 게시본들로 화면용 데이터 (front/src/data/evaluationReliability.json, 커밋)
 *
 * - 값은 측정 요약에서만 옮깁니다. 손으로 적은 값이 섞이지 않도록, 테스트가 게시본으로 화면용 데이터를 다시 만들어 비교합니다.
 * - 게시본에는 답변 원문·원 응답·판정 기록을 넣지 않습니다(허용한 필드만 옮김).
 */

const TARGETS = ['resume', 'interview']
const METRIC_KEYS = ['orderAccuracy', 'extremeOrderAccuracy', 'repeatAgreement', 'undeterminedRate', 'quoteVerifiedRate', 'quoteRelocatedRate']
const COUNT_KEYS = ['orderPairs', 'agreementKeys', 'decidableCriteria', 'undetermined', 'quotesReturned', 'quotesVerified', 'quotesRelocated']
const SAFE_TEXT = /^[\w.\-:가-힣()·,/ ]{1,120}$/

const isRatio = value => value === null || (typeof value === 'number' && value >= 0 && value <= 1)
const isCount = value => value === null || (Number.isInteger(value) && value >= 0)
const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
const isIso = value => typeof value === 'string' && !Number.isNaN(Date.parse(value)) && /^\d{4}-\d{2}-\d{2}T/.test(value)
const safeText = value => typeof value === 'string' && SAFE_TEXT.test(value)

// 측정 요약 형식 검사: 오류 메시지 배열 (빈 배열이면 통과)
function validateSummary(summary, target) {
  const errors = []
  const check = (condition, message) => { if (!condition) errors.push(message) }
  check(summary && typeof summary === 'object', '요약이 객체가 아니에요')
  if (!summary || typeof summary !== 'object') return errors
  check(summary.schemaVersion === 1, 'schemaVersion은 1이어야 해요')
  check(summary.kind === 'evaluation-consistency', 'kind는 evaluation-consistency여야 해요')
  check(summary.target === target, `target이 ${target}이어야 해요 (지금 ${summary.target})`)
  check(safeText(summary.runId), 'runId 형식')
  check(isIso(summary.createdAt) && isDate(summary.date) && summary.createdAt.startsWith(summary.date), 'createdAt·date 형식')
  check(safeText(summary.model), 'model 형식')
  check(['response', 'server-env-default'].includes(summary.modelSource), 'modelSource 값')
  check(safeText(summary.rubricVersion), 'rubricVersion 형식')
  const golden = summary.golden || {}
  check(Number.isInteger(golden.sets) && golden.sets > 0 && Number.isInteger(golden.answers) && golden.answers > 0, 'golden.sets·answers')
  check(typeof golden.status === 'string' && golden.status.length <= 120, 'golden.status')
  check(Number.isInteger(summary.runs) && summary.runs >= 1, 'runs')
  const ev = summary.evaluations || {}
  check([ev.planned, ev.succeeded, ev.failed].every(Number.isInteger) && ev.succeeded + ev.failed === ev.planned, 'evaluations 합계')
  for (const key of METRIC_KEYS) check(isRatio(summary.metrics?.[key] ?? null), `metrics.${key}는 0~1 또는 null`)
  for (const key of COUNT_KEYS) check(isCount(summary.counts?.[key] ?? null), `counts.${key}는 0 이상의 정수 또는 null`)
  const c = summary.counts || {}
  if (Number.isInteger(c.quotesReturned) && Number.isInteger(c.quotesVerified)) check(c.quotesVerified <= c.quotesReturned, '확인된 인용 수가 AI 인용 수보다 많아요')
  const tk = summary.tokens
  check(tk === null || tk === undefined || ([tk.evaluations, tk.avgInput, tk.avgOutput].every(v => Number.isInteger(v) && v >= 0)), 'tokens는 null 또는 평가 수·평균 입력·평균 출력 토큰(정수)')
  const t = summary.targets || {}
  check([t.orderAccuracy, t.repeatAgreement, t.undeterminedRateMax].every(v => typeof v === 'number' && v >= 0 && v <= 1), 'targets 값')
  return errors
}

function validateAgreement(report, target) {
  const errors = []
  const check = (condition, message) => { if (!condition) errors.push(message) }
  check(report?.schemaVersion === 1 && report.kind === 'evaluation-agreement' && report.target === target, '일치도 결과 형식')
  check(Number.isInteger(report?.raters) && report.raters >= 1, '평가자 수')
  const rowOk = row => isCount(row.pairs) && isCount(row.excluded) && isRatio(row.agreement ?? null) &&
    (row.weightedKappa === null || (typeof row.weightedKappa === 'number' && row.weightedKappa >= -1 && row.weightedKappa <= 1))
  check(Array.isArray(report?.aiVsRater) && report.aiVsRater.every(row => /^R\d{1,3}$/.test(row.raterId) && rowOk(row)), 'AI ↔ 평가자 행 (평가자는 R1처럼 익명 번호)')
  check(Array.isArray(report?.raterVsRater) && report.raterVsRater.every(row => Array.isArray(row.raters) && row.raters.every(id => /^R\d{1,3}$/.test(id)) && rowOk(row)), '평가자 ↔ 평가자 행')
  return errors
}

const pickRow = row => ({ pairs: row.pairs, excluded: row.excluded, agreement: row.agreement ?? null, weightedKappa: row.weightedKappa ?? null })

// 게시본: 허용한 필드만 옮깁니다.
function publishSummary(summary, agreement = null) {
  return {
    schemaVersion: 1,
    target: summary.target,
    runId: summary.runId,
    createdAt: summary.createdAt,
    date: summary.date,
    model: summary.model,
    modelSource: summary.modelSource,
    rubricVersion: summary.rubricVersion,
    golden: { version: summary.golden.version ?? null, status: summary.golden.status || '', sets: summary.golden.sets, answers: summary.golden.answers },
    runs: summary.runs,
    evaluations: { planned: summary.evaluations.planned, succeeded: summary.evaluations.succeeded, failed: summary.evaluations.failed },
    metrics: Object.fromEntries(METRIC_KEYS.map(key => [key, summary.metrics?.[key] ?? null])),
    counts: Object.fromEntries(COUNT_KEYS.map(key => [key, summary.counts?.[key] ?? null])),
    targets: { orderAccuracy: summary.targets.orderAccuracy, repeatAgreement: summary.targets.repeatAgreement, undeterminedRateMax: summary.targets.undeterminedRateMax },
    // 평균 토큰 (면접 평가 API는 토큰 수를 돌려주지 않아 null)
    tokens: summary.tokens ? { evaluations: summary.tokens.evaluations, avgInput: summary.tokens.avgInput, avgOutput: summary.tokens.avgOutput } : null,
    agreement: agreement
      ? {
          createdAt: agreement.createdAt,
          raters: agreement.raters,
          aiVsRater: agreement.aiVsRater.map(row => ({ raterId: row.raterId, ...pickRow(row) })),
          raterVsRater: agreement.raterVsRater.map(row => ({ raters: [...row.raters], ...pickRow(row) }))
        }
      : null
  }
}

// 화면용 데이터: 게시본 + 현재 루브릭 버전과 같은지 + 버린 인용 수 + 사전 목표 충족 여부
function buildFrontData(published, currentRubricVersions) {
  const targets = {}
  for (const target of TARGETS) {
    const item = published[target]
    if (!item) { targets[target] = null; continue }
    const { metrics, counts } = item
    const met = (value, goal, lowerIsBetter = false) => (value === null ? null : lowerIsBetter ? value <= goal : value >= goal)
    targets[target] = {
      ...item,
      rubricCurrentVersion: currentRubricVersions[target] || null,
      rubricMatches: item.rubricVersion === currentRubricVersions[target],
      droppedQuotes: Number.isInteger(counts.quotesReturned) && Number.isInteger(counts.quotesVerified) ? counts.quotesReturned - counts.quotesVerified : null,
      targetsMet: {
        orderAccuracy: met(metrics.orderAccuracy, item.targets.orderAccuracy),
        repeatAgreement: met(metrics.repeatAgreement, item.targets.repeatAgreement),
        undeterminedRate: met(metrics.undeterminedRate, item.targets.undeterminedRateMax, true)
      }
    }
  }
  return { schemaVersion: 1, targets }
}

module.exports = { TARGETS, METRIC_KEYS, COUNT_KEYS, validateSummary, validateAgreement, publishSummary, buildFrontData }
