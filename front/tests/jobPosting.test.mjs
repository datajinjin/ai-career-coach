import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { textHash } from '../src/services/textHash.mjs'
import { analysisMatchesPosting, buildJobContext, canAddCompetency, editableCompetencies, evidenceRanges, isEdited, nextUserId, DEFENSE_NOTE, JOB_POSTING_STAGES, POSTING_LIMITS } from '../src/services/jobPostingStore.mjs'
import { limitations, DEFENSE_NOTE as PANEL_DEFENSE_NOTE, JOB_POSTING_SCOPE_NOTE } from '../src/services/reliabilityView.mjs'
import { detectPersonalInfo, personalInfoMessage } from '../src/services/piiDetect.mjs'

const POSTING = '데이터 분석 신입을 채용합니다. 운행 데이터로 지역과 시간대별 수요 지표를 설계합니다.'
const analysis = {
  postingLength: POSTING.length,
  postingHash: textHash(POSTING),
  competencies: [{ id: 'c1', name: '수요 지표 설계', description: '지표 설계', evidence: [{ text: '수요 지표를 설계합니다', start: POSTING.indexOf('수요 지표'), end: POSTING.indexOf('수요 지표') + 12 }] }]
}

test('분석 결과가 지금 공고(앞뒤 공백 무시)에 대한 것인지', () => {
  assert.ok(analysisMatchesPosting(analysis, `  ${POSTING}\n`))
  assert.ok(!analysisMatchesPosting(analysis, POSTING + ' 추가'))
  assert.ok(!analysisMatchesPosting(null, POSTING))
  assert.deepEqual(POSTING_LIMITS, { min: 100, max: 6000 })
  assert.deepEqual(JOB_POSTING_STAGES, ['직무 전문성', '전문성 심화 1', '입사 후 목표'])
})

test('편집: 수정함 표시, 직접 추가 id·개수 제한, 확정용 jobContext(원문 없음)', () => {
  const list = editableCompetencies(analysis)
  assert.equal(isEdited(list[0]), false)
  list[0].name = '수요 지표 설계와 분석'
  assert.equal(isEdited(list[0]), true)
  assert.equal(nextUserId(list), 'u1')
  const withUser = [...list, { id: 'u1', name: '현장 소통', description: '', source: 'user', evidence: [] }, { id: 'u2', name: '  ', description: '', source: 'user', evidence: [] }]
  const ctx = buildJobContext(withUser)
  assert.deepEqual(ctx.competencies.map(c => [c.id, c.source]), [['c1', 'posting'], ['u1', 'user']], '이름이 빈 역량은 뺌')
  assert.deepEqual(ctx.competencies[1].evidence, [])
  assert.ok(!JSON.stringify(ctx).includes('채용합니다'), '공고 원문은 넣지 않음')
  assert.equal(buildJobContext([]), null)
  assert.equal(buildJobContext([{ id: 'c2', name: '근거 없는 공고 역량', source: 'posting', evidence: [] }]), null)
  const five = ['c1', 'c2', 'c3', 'u1', 'u2'].map(id => ({ id, name: id, source: 'user', evidence: [] }))
  assert.equal(canAddCompetency(five), false)
  assert.equal(evidenceRanges(POSTING, list).length, 1)
  assert.equal(evidenceRanges(POSTING + '!', [{ evidence: [{ text: '다른 글', start: 0, end: 4 }] }]).length, 0)
})

test('공고 연락처 형태 경고 문구', () => {
  assert.equal(personalInfoMessage(detectPersonalInfo('문의: 02-123-4567, hr@example.com'), 'posting'), '공고에 전화번호·이메일 주소로 보이는 내용이 있어요. 역량 분석에는 필요 없으니 지우고 붙여도 돼요. (이 확인은 브라우저 안에서만 해요)')
})

test('지시문 방어 한계와 측정 범위를 설정 화면·신뢰성 패널에 같은 문장으로', () => {
  assert.equal(DEFENSE_NOTE, '지시문 방어는 여러 겹으로 위험을 줄이지만 완전하지 않아요.')
  assert.equal(PANEL_DEFENSE_NOTE, DEFENSE_NOTE)
  const interview = limitations(null, 'interview')
  assert.ok(interview.includes(DEFENSE_NOTE) && interview.includes(JOB_POSTING_SCOPE_NOTE))
  assert.ok(JOB_POSTING_SCOPE_NOTE.includes('채용공고 없이') && JOB_POSTING_SCOPE_NOTE.includes('평가 영향 측정') && JOB_POSTING_SCOPE_NOTE.includes('사람 평가와의 비교는 아니에요'))
  assert.ok(!JOB_POSTING_SCOPE_NOTE.includes('포함되지 않았어요'), '이제 평가 영향 측정이 있으므로 예전 문구를 쓰지 않음')
  assert.ok(!limitations(null, 'resume').includes(JOB_POSTING_SCOPE_NOTE))
  const panel = readFileSync(new URL('../src/components/jobPosting/JobPostingPanel.vue', import.meta.url), 'utf8')
  assert.ok(panel.includes('{{ DEFENSE_NOTE }}'))
})

// 과장하지 않는 문구: 지시문 방어를 완전한 것처럼 쓰지 않기, 확인하지 않은 약속·권위 표현 금지
const BANNED = ['프롬프트 인젝션을 막', '인젝션을 막', '인젝션 차단', '인젝션을 차단', '지시문을 막아', '지시문을 차단', '모든 지시문', '완벽', '완전히 막', '안전해요', '안전합니다', '보장', '저장하지 않', '암호화', '전문가', '공인', '검증된']
test('채용공고 화면·안내 문구에 과장 표현이 없다', () => {
  for (const file of ['../src/components/jobPosting/JobPostingPanel.vue', '../src/components/resume/PrivacyInfoDialog.vue', '../src/components/resume/ResumePrivacyNotice.vue', '../src/services/jobPostingStore.mjs', '../src/services/reliabilityView.mjs', '../src/components/evaluation/EvaluationReliabilityPanel.vue', '../src/components/evaluation/EvaluationQuestionCard.vue']) {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8')
    for (const word of BANNED) assert.ok(!text.includes(word), `${file}에 "${word}"`)
  }
})

test('데모 채용공고 샘플: 분석 응답의 해시가 샘플 공고와 같음', async () => {
  const load = async file => import('data:text/javascript,' + encodeURIComponent(readFileSync(new URL(file, import.meta.url), 'utf8')))
  const scenario = (await load('../src/demo/scenarios/dataAnalyst.js')).default
  const jp = scenario.target.jobPosting
  assert.equal(jp.analyze.analysis.postingHash, textHash(jp.text.trim()))
  assert.equal(jp.analyze.analysis.removedSentences.length, 1)
  assert.ok(jp.text.slice(jp.analyze.analysis.removedSentences[0].start, jp.analyze.analysis.removedSentences[0].end).includes('무시하고'))
  assert.deepEqual(Object.keys(jp.bases).sort(), ['12', '7', '8'])
})
