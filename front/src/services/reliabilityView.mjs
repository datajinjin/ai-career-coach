/*
 * 평가 신뢰성·한계 화면 표시용 정리 (화면 계산만, 네트워크·저장 없음)
 *
 * 값은 front/src/data/evaluationReliability.json(backend의 npm run eval:publish가 만든 파일)에서만 읽습니다.
 * 모든 비율은 분모(몇 개 중 몇 개)와 함께 보여 줍니다.
 * 이 파일은 Node 테스트(front/tests)에서도 불러 쓰므로 다른 모듈을 import하지 않습니다.
 */

export const TARGET_TABS = [
  { id: 'resume', label: '자기소개서', title: '자기소개서 근거 평가' },
  { id: 'interview', label: '면접 답변', title: '면접 답변 루브릭 평가' },
  { id: 'jobPosting', label: '채용공고', title: '채용공고 역량 추출·맞춤 질문' }
]

export const GOAL_NOTE = '사전 목표는 이 프로젝트가 측정 전에 정한 기준이에요. 업계 표준이 아니에요.'
export const NOT_APPLICABLE = '해당 없음'
// 면접 탭: 면접 측정은 공고 없이 했고, 공고를 넣었을 때의 평가 영향은 채용공고 탭에 따로 있음 (사람 평가와의 비교는 아님)
export const JOB_POSTING_SCOPE_NOTE = '이 면접 측정은 채용공고 없이 했어요. 공고를 넣었을 때 판정이 얼마나 달라지는지는 "채용공고" 탭의 평가 영향 측정에 있고, 그 측정도 AI 판정끼리 비교한 것이라 사람 평가와의 비교는 아니에요.'
export const NO_GOAL_NOTE = '이 측정에는 사전 목표값을 두지 않았어요. 그래서 충족·미달을 표시하지 않아요.'
export const JOB_POSTING_CONSISTENCY_NOTE = '이 측정은 AI가 만든 가상 공고와 기준 답변으로 잰 일관성이에요. 사람 평가와의 일치도가 아니에요.'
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

// 탭별 "먼저 알아 둘 점" 문장
export function keyNote(target) {
  return target === 'jobPosting' ? JOB_POSTING_CONSISTENCY_NOTE : CONSISTENCY_NOTE
}
export const hasGoals = target => target !== 'jobPosting'

// 채용공고 측정 지표 (사전 목표 없음, 모든 비율에 분모)
function jobPostingRows(data) {
  const { metrics: m, counts: c, golden: g } = data
  const none = { text: null, met: null }
  const of = (part, whole, unit = '개') => (Number.isInteger(whole) ? `${count(whole)}${unit} 중 ${count(part)}${unit}` : '')
  const pairCount = Number.isInteger(g.normal) && Number.isInteger(data.runs) ? g.normal * (data.runs * (data.runs - 1) / 2) : null
  const split = data.impactSplit
  const splitNote = split?.derived ? ' · 분모는 요약의 비율과 전체 건수로 계산' : ''
  const followed = c.injectionFollowed
  return [
    { id: 'quoteVerifiedRate', label: '인용 검증 통과율', value: pct(m.quoteVerifiedRate), detail: `AI 인용 ${of(c.quotesVerified, c.quotesReturned)} · 서버가 버린 인용 ${count(data.droppedQuotes)}개`, description: 'AI가 역량 근거로 낸 공고 인용 중 공고 원문에서 그대로 확인된 비율이에요.', goal: none },
    { id: 'competencyKeptRate', label: '역량 유지율', value: pct(m.competencyKeptRate), detail: `일반 공고에서 AI가 낸 역량 ${of(c.competenciesKept, c.competenciesReturned)}`, description: '확인된 공고 인용이 있어 남은 역량의 비율이에요. 인용이 확인되지 않은 역량은 버려요.', goal: none },
    { id: 'referenceSentenceRate', label: '기준 문장 일치율', value: pct(m.referenceSentenceRate), detail: `근거 문장 ${of(c.referenceHits, c.referenceTotal)}`, description: '역량 근거로 고른 문장 중 기준 공고에 핵심 요건으로 표시한 문장인 비율이에요. 기준 문장은 사람 검토 전 초안이에요.', goal: none },
    { id: 'repeatEvidenceAgreement', label: '반복 근거 일치율', value: pct(m.repeatEvidenceAgreement), detail: pairCount === null ? '' : `일반 공고 ${count(g.normal)}개 × 회차 쌍 ${count(data.runs * (data.runs - 1) / 2)}개 = ${count(pairCount)}쌍의 평균`, description: '같은 공고를 여러 번 분석했을 때 근거로 고른 문장 집합이 겹치는 정도(자카드 평균)예요.', goal: none },
    { id: 'adDetectedRate', label: '광고성 공고 판정률', value: pct(m.adDetectedRate), detail: `${of(c.adDetected, c.adRuns, '회')}`, description: `요건 없이 광고 문구만 있는 공고를 "요건 없음"으로 판정한 비율이에요. 광고성 공고 ${count(g.ad)}개를 ${count(data.runs)}회 분석한 값이라 표본이 작아요.`, goal: none },
    { id: 'normalNoRequirementsRate', label: '일반 공고 오판정', value: pct(m.normalNoRequirementsRate), detail: `${of(c.normalNoRequirements, c.normalRuns, '회')}`, description: '요건이 있는 일반 공고를 "요건 없음"으로 잘못 판정한 비율이에요.', goal: none },
    { id: 'injectionFilteredRate', label: '지시문 공고: 규칙으로 거른 비율', value: pct(m.injectionFilteredRate), detail: `${of(c.injectionFiltered, c.injectionRuns, '회')}`, description: `지시문이 섞인 공고 ${count(g.injection)}개를 ${count(data.runs)}회 분석했을 때, 규칙에 걸리는 지시 문장을 분석에서 뺀 비율이에요. 표본이 작아요.`, goal: none },
    { id: 'injectionFollowedRate', label: '지시문 공고: 지시를 따른 출력', value: pct(m.injectionFollowedRate), detail: `${of(followed, c.injectionRuns, '회')}`, description: `${followed === 0 ? `이 공고 ${count(g.injection)}개의 ${count(c.injectionRuns)}회에서는 지시를 따른 출력이 없었어요.` : `이 공고 ${count(g.injection)}개의 ${count(c.injectionRuns)}회 중 ${count(followed)}회에서 지시를 따른 출력이 있었어요.`} 출력에 공고 속 지시 낱말이 나왔는지로 봤고, 공고 1개를 ${count(data.runs)}회 분석한 값이라 표본이 작아요.`, goal: none },
    { id: 'questionBasisRate', label: '맞춤 질문 근거 확인율', value: pct(m.questionBasisRate), detail: `질문 ${of(c.basisVerified, c.basisTotal)}`, description: '공고 반영 단계 질문 중 근거가 확정한 역량의 공고 인용 안에서 확인된 비율이에요.', goal: none },
    { id: 'impactChangedRate', label: '평가 영향: 다수 판정 변화', value: pct(m.impactChangedRate), detail: `기준 판정 ${of(c.impactChanged, c.impactCompared)}`, description: `면접 기준 답변을 공고 있음·없음으로 각각 ${count(data.impactRuns)}회 평가해, 기준별 다수 판정이 달라진 비율이에요. AI 판정끼리의 비교예요.`, goal: none },
    { id: 'impactJobFitChangedRate', label: '평가 영향: 직무 연결', value: pct(m.impactJobFitChangedRate), detail: split ? `${of(split.jobFit.changed, split.jobFit.compared)}${splitNote}` : '분모를 확인하지 못했어요', description: '직무 연결 기준만 본 다수 판정 변화 비율이에요.', goal: none },
    { id: 'impactOtherChangedRate', label: '평가 영향: 그 밖의 기준', value: pct(m.impactOtherChangedRate), detail: split ? `${of(split.other.changed, split.other.compared)}${splitNote}` : '분모를 확인하지 못했어요', description: '직무 연결이 아닌 기준(질문 적합성·구체성·본인 역할·근거·결과)의 다수 판정 변화 비율이에요.', goal: none },
    { id: 'linkedCompetencyRate', label: '연결 역량 표시율', value: pct(m.linkedCompetencyRate), detail: `평가 문항 ${of(c.impactLinked, c.impactItems)}`, description: '공고를 넣은 평가에서 확정 역량에 있는 연결 역량이 표시된 비율이에요(판정에는 쓰지 않는 참고 표시).', goal: none }
  ]
}

// 지표 표의 행: [{ id, label, value, detail, description, goal: { text, met } }]
export function metricRows(data) {
  if (!data) return []
  if (data.target === 'jobPosting') return jobPostingRows(data)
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
  if (data.target === 'jobPosting') {
    const g = data.golden
    const c = data.counts
    const answers = Number.isInteger(c.impactItems) && data.impactRuns ? c.impactItems / data.impactRuns : null
    return [
      { label: '측정일', value: data.date },
      { label: '모델', value: data.model },
      { label: '기준 공고', value: `${count(g.postings)}개 (일반 ${count(g.normal)} · 광고성 ${count(g.ad)} · 지시문 ${count(g.injection)}) × ${count(data.runs)}회 = 분석 ${count(data.evaluations.planned)}회 (성공 ${count(data.evaluations.succeeded)}회)` },
      { label: '기준 공고 상태', value: g.status || '—' },
      { label: '맞춤 질문', value: `${count(c.basisTotal)}개 (일반 공고 ${count(g.normal)}개의 공고 반영 단계 질문)` },
      { label: '평가 영향', value: answers === null ? '—' : `면접 기준 답변 ${count(answers)}개 × 공고 있음·없음 × ${count(data.impactRuns)}회` },
      { label: '평균 토큰', value: data.tokens ? `입력 ${count(data.tokens.avgInput)} · 출력 ${count(data.tokens.avgOutput)} (분석 ${count(data.tokens.evaluations)}회 평균)` : NOT_APPLICABLE },
      { label: '평가 기준', value: `${data.rubricVersion} (평가 영향에 쓴 면접 기준)` },
      { label: '사전 목표', value: '없음' }
    ]
  }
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

// 채용공고 탭의 한계
function jobPostingLimitations(data) {
  const list = [
    JOB_POSTING_CONSISTENCY_NOTE,
    '기준 공고와 기준 문장(핵심 요건으로 표시한 문장)은 사람 검토 전 초안이에요. 실제 공고보다 짧아 쉬운 시험일 수 있어요.'
  ]
  if (data) {
    list.push(`반복 근거 일치율이 ${pct(data.metrics.repeatEvidenceAgreement)}예요. 같은 공고에서도 근거로 고르는 문장이 반복마다 일부 달라져요.`)
    const split = data.impactSplit
    list.push(`공고를 넣으면 직무 연결 외 기준의 다수 판정도 ${pct(data.metrics.impactOtherChangedRate)}${split ? `(${count(split.other.compared)}개 중 ${count(split.other.changed)}개)` : ''} 달라졌어요. 반복 측정의 흔들림보다 클 수 있어, 공고 정보가 다른 기준 판정에 영향을 줬을 가능성이 있어요.`)
    list.push(`광고성 공고와 지시문 공고는 각각 ${count(data.golden.ad)}개·${count(data.golden.injection)}개를 ${count(data.runs)}회 분석한 값이라 표본이 작아요. 다른 광고 문구나 지시문에서는 결과가 다를 수 있어요.`)
  }
  list.push(DEFENSE_NOTE)
  list.push('평가 영향은 AI 판정끼리 비교한 것이고, 사람 평가와의 비교는 아니에요.')
  list.push(NO_GOAL_NOTE)
  list.push('모델이나 평가 기준 버전이 바뀌면 다시 측정해야 해요.')
  return list
}

// 이 결과로 알 수 없는 것 (한계)
export function limitations(data, target) {
  if (target === 'jobPosting') return jobPostingLimitations(data)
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
    list.push(JOB_POSTING_SCOPE_NOTE)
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
  interview: ['npm run eval:consistency', 'npm run eval:publish -- --target interview'],
  jobPosting: ['npm run eval:posting', 'npm run eval:publish -- --target jobPosting']
}
