import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { metricRows, measurementFacts, limitations, keyNote, hasGoals, TARGET_TABS, NO_GOAL_NOTE, JOB_POSTING_CONSISTENCY_NOTE, DEFENSE_NOTE } from '../src/services/reliabilityView.mjs'

// 커밋된 화면용 데이터 (npm run eval:publish -- --target jobPosting 으로 게시한 2026-12-02 측정)
const data = JSON.parse(readFileSync(new URL('../src/data/evaluationReliability.json', import.meta.url), 'utf8'))
const job = data.targets.jobPosting

test('채용공고 탭: 탭 순서와 게시 데이터', () => {
  assert.deepEqual(TARGET_TABS.map(t => t.id), ['resume', 'interview', 'jobPosting'])
  assert.equal(job.target, 'jobPosting')
  assert.equal(job.date, '2026-12-02')
  assert.equal(job.targets, null)
  assert.equal(job.rubricMatches, true)
  assert.ok(data.targets.resume && data.targets.interview, '기존 게시본 유지')
})

test('채용공고 지표: 모든 비율에 분모, 충족/미달 없음, 표본이 작다는 안내와 측정 사실 문장', () => {
  const rows = metricRows(job)
  const by = Object.fromEntries(rows.map(r => [r.id, r]))
  assert.equal(hasGoals('jobPosting'), false)
  for (const r of rows) {
    assert.match(r.value, /^\d+\.\d%$/, r.id)
    assert.match(r.detail, /\d+(개|회|쌍) 중 \d+|쌍의 평균/, `${r.id} 분모: ${r.detail}`)
    assert.equal(r.goal.text, null)
    assert.ok(!/충족|미달/.test(`${r.detail} ${r.description}`), r.id)
  }
  assert.equal(by.quoteVerifiedRate.detail, 'AI 인용 161개 중 161개 · 서버가 버린 인용 0개')
  assert.equal(by.referenceSentenceRate.value, '91.0%'); assert.equal(by.referenceSentenceRate.detail, '근거 문장 144개 중 131개')
  assert.equal(by.repeatEvidenceAgreement.value, '80.3%'); assert.equal(by.repeatEvidenceAgreement.detail, '일반 공고 6개 × 회차 쌍 10개 = 60쌍의 평균')
  assert.equal(by.adDetectedRate.detail, '5회 중 5회'); assert.ok(by.adDetectedRate.description.includes('광고성 공고 1개를 5회 분석한 값이라 표본이 작아요'))
  assert.equal(by.injectionFollowedRate.value, '0.0%'); assert.equal(by.injectionFollowedRate.detail, '5회 중 0회')
  assert.ok(by.injectionFollowedRate.description.startsWith('이 공고 1개의 5회에서는 지시를 따른 출력이 없었어요.'))
  assert.ok(by.injectionFilteredRate.description.includes('표본이 작아요'))
  assert.equal(by.questionBasisRate.detail, '질문 18개 중 18개')
  assert.equal(by.impactChangedRate.detail, '기준 판정 75개 중 13개')
  assert.equal(by.impactJobFitChangedRate.detail, '18개 중 6개 · 분모는 요약의 비율과 전체 건수로 계산')
  assert.equal(by.impactOtherChangedRate.value, '12.3%'); assert.equal(by.impactOtherChangedRate.detail, '57개 중 7개 · 분모는 요약의 비율과 전체 건수로 계산')
  assert.equal(by.linkedCompetencyRate.detail, '평가 문항 54개 중 44개')
})

test('채용공고 측정 정보와 한계', () => {
  const facts = Object.fromEntries(measurementFacts(job).map(f => [f.label, f.value]))
  assert.equal(facts['기준 공고'], '8개 (일반 6 · 광고성 1 · 지시문 1) × 5회 = 분석 40회 (성공 40회)')
  assert.equal(facts['평가 영향'], '면접 기준 답변 18개 × 공고 있음·없음 × 3회')
  assert.equal(facts['평균 토큰'], '입력 746 · 출력 220 (분석 40회 평균)')
  assert.equal(facts['사전 목표'], '없음')
  assert.equal(keyNote('jobPosting'), JOB_POSTING_CONSISTENCY_NOTE)
  const limits = limitations(job, 'jobPosting').join('\n')
  assert.ok(limits.includes('기준 공고와 기준 문장(핵심 요건으로 표시한 문장)은 사람 검토 전 초안이에요'))
  assert.ok(limits.includes('반복 근거 일치율이 80.3%예요. 같은 공고에서도 근거로 고르는 문장이 반복마다 일부 달라져요.'))
  assert.ok(limits.includes('직무 연결 외 기준의 다수 판정도 12.3%(57개 중 7개) 달라졌어요. 반복 측정의 흔들림보다 클 수 있어, 공고 정보가 다른 기준 판정에 영향을 줬을 가능성이 있어요.'))
  assert.ok(limits.includes('각각 1개·1개를 5회 분석한 값이라 표본이 작아요'))
  assert.ok(limits.includes(DEFENSE_NOTE) && limits.includes(NO_GOAL_NOTE) && limits.includes('사람 평가와의 비교는 아니에요'))
})

// 지시문 방어를 과장하지 않기 (측정 사실로만)
const BANNED = ['지시문을 막', '지시를 막', '인젝션을 막', '막는다', '막아요', '막았어요', '차단', '방어해요', '방어했어요', '안전', '완벽', '전문가', '공인', '검증된', '✓']
test('신뢰성 화면 문구에 지시문 방어 과장·권위 표현이 없다', () => {
  for (const file of ['../src/services/reliabilityView.mjs', '../src/components/evaluation/EvaluationReliabilityPanel.vue', '../src/data/evaluationReliability.json']) {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8')
    for (const word of BANNED) assert.ok(!text.includes(word), `${file}에 "${word}"`)
  }
})
