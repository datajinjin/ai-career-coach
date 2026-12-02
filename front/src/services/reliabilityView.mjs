/*
 * 평가 신뢰성·한계 화면 표시용 정리 (화면 계산만, 네트워크·저장 없음)
 *
 * 값은 front/src/data/evaluationReliability.json(backend의 npm run eval:publish가 만든 파일)에서만 읽습니다.
 * 모든 비율은 분모(몇 개 중 몇 개)와 함께 보여 줍니다.
 * 이 파일은 Node 테스트(front/tests)에서도 불러 쓰므로 다른 모듈을 import하지 않습니다.
 */

export const TARGET_TABS = [
  { id: 'resume', label: '자기소개서', title: '자기소개서 근거 평가' },
  { id: 'interview', label: '면접 답변', title: '면접 답변 루브릭 평가' }
]

export const GOAL_NOTE = '사전 목표는 이 프로젝트가 측정 전에 정한 기준이에요. 업계 표준이 아니에요.'
export const NOT_APPLICABLE = '해당 없음'
export const JOB_POSTING_NOT_MEASURED = '채용공고를 넣은 면접의 평가는 이 측정에 포함되지 않았어요.'
// 설정 화면(services/jobPostingStore.mjs)과 같은 문장
export const DEFENSE_NOTE = '지시문 방어는 여러 겹으로 위험을 줄이지만 완전하지 않아요.'
export const CONSISTENCY_NOTE = '이 측정은 AI가 만든 기준 답변에 대한 판정의 일관성이에요. 사람 평가와의 일치도가 아니에요.'

const pct = value => (value === null || value === undefined ? '측정 안 됨' : `${(Math.round(value * 1000) / 10).toFixed(1)}%`)
const count = value => (Number.isInteger(value) ? value.toLocaleString('ko-KR') : '—')
const partOf = (ratio, total) => (ratio === null || !Number.isInteger(total) ? null : Math.round(ratio * total))

export function formatPercent(value) {
  return pct(value)
}

function goalText(goal, met, lowerIsBetter) {
  if (typeof goal !== 'number') return { text: '—', met: null }
  const base = `${Math.round(goal * 100)}% ${lowerIsBetter ? '이하' : '이상'}`
  if (met === null || met === undefined) return { text: `${base} · 측정 안 됨`, met: null }
  return { text: `${base} · ${met ? '충족' : '미달'}`, met }
}

// 지표 표의 행: [{ id, label, value, detail, description, goal: { text, met } }]
export function metricRows(data) {
  if (!data) return []
  const { metrics: m, counts: c, targets: t, targetsMet: met = {} } = data
  const correct = partOf(m.orderAccuracy, c.orderPairs)
  const rows = [
    {
      id: 'orderAccuracy',
      label: '순서 정확도',
      value: pct(m.orderAccuracy),
      detail: correct === null ? '' : `${count(c.orderPairs)}쌍 중 ${count(correct)}쌍`,
      description: `같은 질문의 좋음·보통·보완 필요 답변을 평가했을 때 점수 순서가 맞은 비율이에요. 좋음과 보완 필요 두 답변만 비교하면 ${pct(m.extremeOrderAccuracy)}예요.`,
      goal: goalText(t.orderAccuracy, met.orderAccuracy, false)
    },
    {
      id: 'repeatAgreement',
      label: '반복 일치율',
      value: pct(m.repeatAgreement),
      detail: Number.isInteger(c.agreementKeys) ? `답변·기준 ${count(c.agreementKeys)}개, 각 ${count(data.runs)}회` : '',
      description: '같은 답변의 같은 기준을 여러 번 평가했을 때, 가장 많이 나온 판정과 같은 판정이 나온 비율이에요.',
      goal: goalText(t.repeatAgreement, met.repeatAgreement, false)
    },
    {
      id: 'undeterminedRate',
      label: '판단 보류 비율',
      value: pct(m.undeterminedRate),
      detail: Number.isInteger(c.decidableCriteria) ? `${count(c.decidableCriteria)}개 판정 중 ${count(c.undetermined)}개` : '',
      description: '근거 문장을 확인하지 못해 판정하지 않은 비율이에요.',
      goal: goalText(t.undeterminedRateMax, met.undeterminedRate, true)
    },
    {
      id: 'quoteVerifiedRate',
      label: '인용 검증 통과율',
      value: pct(m.quoteVerifiedRate),
      detail: Number.isInteger(c.quotesReturned) ? `AI 인용 ${count(c.quotesReturned)}개 중 ${count(c.quotesVerified)}개 · 서버가 버린 인용 ${count(data.droppedQuotes)}개` : '',
      description: 'AI가 근거로 낸 인용 중 답변 원문에서 그대로 확인된 비율이에요. 확인되지 않은 인용은 서버가 버려요.',
      goal: { text: '—', met: null }
    }
  ]
  // 면접 평가는 문장 번호로 인용을 찾지 않아 재배치 개념이 없습니다(null → 해당 없음).
  const relocated = m.quoteRelocatedRate !== null && m.quoteRelocatedRate !== undefined
  rows.push({
    id: 'quoteRelocatedRate',
    label: '인용 재배치 비율',
    value: relocated ? pct(m.quoteRelocatedRate) : NOT_APPLICABLE,
    detail: relocated
      ? (Number.isInteger(c.quotesRelocated) ? `확인된 인용 ${count(c.quotesVerified)}개 중 ${count(c.quotesRelocated)}개` : '')
      : '면접 평가는 문장 번호로 인용을 찾지 않아요',
    description: '확인된 인용 중 AI가 가리킨 문장이 아닌 곳에서 찾은 비율이에요. 답변 전체에서 딱 한 번 나올 때만 인정해요.',
    goal: { text: '—', met: null }
  })
  return rows
}

// 측정 정보 한 줄들
export function measurementFacts(data) {
  if (!data) return []
  return [
    { label: '측정일', value: data.date },
    { label: '모델', value: data.modelSource === 'server-env-default' ? `${data.model} (측정 스크립트 환경 설정 기준)` : data.model },
    { label: '기준 답변', value: `${count(data.golden.answers)}개 (${count(data.golden.sets)}세트 × 3수준) × ${count(data.runs)}회 = 평가 ${count(data.evaluations.planned)}회 (성공 ${count(data.evaluations.succeeded)}회)` },
    { label: '기준 답변 상태', value: data.golden.status || '—' },
    {
      label: '평균 토큰',
      value: data.tokens
        ? `입력 ${count(data.tokens.avgInput)} · 출력 ${count(data.tokens.avgOutput)} (평가 ${count(data.tokens.evaluations)}회 평균)`
        : `${NOT_APPLICABLE} (면접 평가 API는 토큰 수를 돌려주지 않아요)`
    },
    { label: '평가 기준', value: data.rubricVersion }
  ]
}

// 이 결과로 알 수 없는 것 (한계)
export function limitations(data, target) {
  const list = [
    CONSISTENCY_NOTE + ' 사람이 같은 답변을 평가했을 때 얼마나 같은 판정이 나오는지는 아직 재지 않았어요.',
    '기준 답변은 짧고 좋음·보통·보완 필요의 차이가 뚜렷하게 쓰여 있어 쉬운 시험일 수 있어요. 실제 답변은 수준이 더 애매할 수 있어요.',
    '반복 일치율은 같은 판정을 반복하는지(일관성)를 본 것이고, 판정이 맞는지(타당성)를 본 것이 아니에요.',
    '인용 검증은 인용이 답변 원문에 그대로 있는지만 확인해요. 그 인용이 판정을 잘 뒷받침하는지는 따로 보지 않았어요.',
    data
      ? `기준 답변 ${count(data.golden.answers)}개 × ${count(data.runs)}회의 작은 측정이에요. 모델이나 평가 기준 버전이 바뀌면 다시 측정해야 해요.`
      : '모델이나 평가 기준 버전이 바뀌면 다시 측정해야 해요.',
    '재도전의 "변화 작음(±1점)" 기준은 통계적으로 계산한 오차 범위가 아니라 이 서비스가 정한 제안값이에요.',
    GOAL_NOTE
  ]
  if (target === 'interview') {
    // 채용공고 맞춤 질문(W7): 측정은 공고 없이 했고, 지시문 방어는 완전하지 않습니다.
    list.push(JOB_POSTING_NOT_MEASURED)
    list.push(DEFENSE_NOTE)
  }
  if (target === 'interview' && data?.modelSource === 'server-env-default') {
    list.push('면접 평가 API는 모델 이름을 돌려주지 않아서, 모델은 측정 스크립트를 실행한 환경 설정을 기준으로 적었어요.')
  }
  return list
}

// 사람 평가와의 일치도 표 (데이터가 있을 때만)
export function agreementRows(data) {
  const agreement = data?.agreement
  if (!agreement) return []
  const kappa = value => (value === null || value === undefined ? '계산 불가' : value.toFixed(2))
  return [
    ...agreement.aiVsRater.map(row => ({ key: `ai-${row.raterId}`, label: `AI ↔ ${row.raterId}`, agreement: pct(row.agreement), kappa: kappa(row.weightedKappa), pairs: `비교 ${count(row.pairs)}건 · 제외 ${count(row.excluded)}건` })),
    ...agreement.raterVsRater.map(row => ({ key: `r-${row.raters.join('-')}`, label: `${row.raters.join(' ↔ ')}`, agreement: pct(row.agreement), kappa: kappa(row.weightedKappa), pairs: `비교 ${count(row.pairs)}건 · 제외 ${count(row.excluded)}건` }))
  ]
}

export const MEASURE_STEPS = {
  resume: ['npm run eval:consistency -- --target resume', 'npm run eval:publish -- --target resume'],
  interview: ['npm run eval:consistency', 'npm run eval:publish -- --target interview']
}
