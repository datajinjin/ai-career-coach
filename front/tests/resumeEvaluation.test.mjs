import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { textHash } from '../src/services/textHash.mjs'
import { detectPersonalInfo, personalInfoMessage } from '../src/services/piiDetect.mjs'
import { MAX_PER_ENTRY, addEvaluation, emptyEvaluationStore, evaluationSignature, findEvaluation, isUsableEvaluation, readEvaluationStore, withoutEntry } from '../src/services/resumeEvaluationStore.mjs'

const rubric = JSON.parse(readFileSync(new URL('../src/data/resumeRubric.json', import.meta.url), 'utf8'))

test('답변 해시: 서버(textHash)와 같은 값', () => {
  assert.equal(textHash(''), '811c9dc5')
  assert.equal(textHash('a'), 'e40c292c')
  assert.notEqual(textHash('자기소개서'), textHash('자기소개서 '))
})

test('개인정보 형태 감지: 전화번호·이메일·주민등록번호 형태만, 값은 돌려주지 않음', () => {
  assert.deepEqual(detectPersonalInfo('연락처는 010-1234-5678입니다'), ['phone'])
  assert.deepEqual(detectPersonalInfo('01012345678'), ['phone'])
  assert.deepEqual(detectPersonalInfo('사무실 02-123-4567'), ['phone'])
  assert.deepEqual(detectPersonalInfo('메일 hong.gildong@example.co.kr 로'), ['email'])
  assert.deepEqual(detectPersonalInfo('주민번호 990101-1234567'), ['rrn'])
  assert.deepEqual(detectPersonalInfo('9901011234567'), ['rrn'])
  assert.deepEqual(detectPersonalInfo('a@b.io', '010 1234 5678', '000101-3123456'), ['phone', 'email', 'rrn'])
  // 걸리면 안 되는 흔한 숫자
  assert.deepEqual(detectPersonalInfo('설문 응답 1,200건, 응답률 12%p, 2024년 3월 15일, 학번 20231234'), [])
  assert.deepEqual(detectPersonalInfo('주문번호 991301-1234567'), [], '13월은 날짜가 아님')
  assert.deepEqual(detectPersonalInfo(''), [])
  assert.equal(personalInfoMessage([]), '')
  assert.equal(personalInfoMessage(['phone', 'email']), '전화번호·이메일 주소로 보이는 내용이 있어요. 꼭 필요하지 않다면 지워 주세요. (이 확인은 브라우저 안에서만 해요)')
})

const ANSWER = '저는 데이터로 고객 경험을 개선하는 분석가가 되고 싶어 지원했습니다. 응답률이 12%p 올랐습니다.'
const payload = { company: ' 가상기업 ', position: '데이터 분석', question: '지원 동기?', answer: `  ${ANSWER}\n` }
const evaluationFor = (answer, extra = {}) => ({
  version: 1, rubricVersion: rubric.version, answerLength: answer.length, answerHash: textHash(answer),
  item: { status: 'done', criteria: [] }, ...extra
})

test('근거 평가 저장: 같은 내용(앞뒤 공백 무시)이면 찾고, 하나라도 다르면 찾지 않음', () => {
  let store = emptyEvaluationStore(rubric.version)
  store = addEvaluation(store, 1, payload, evaluationFor(ANSWER))
  assert.ok(findEvaluation(store, 1, { ...payload, company: '가상기업', answer: ANSWER }))
  assert.equal(findEvaluation(store, 1, { ...payload, answer: ANSWER + ' 추가' }), null)
  assert.equal(findEvaluation(store, 1, { ...payload, question: '다른 문항' }), null)
  assert.equal(findEvaluation(store, 2, payload), null, '다른 문항 id')
  assert.notEqual(evaluationSignature(payload), evaluationSignature({ ...payload, position: '기획' }))
})

test('근거 평가 저장: 문항당 최근 2개 보관(되돌리기 후 원래 평가 복원), 같은 내용은 덮어씀', () => {
  const revised = ANSWER.replace('고객 경험', '이용 경험')
  let store = emptyEvaluationStore(rubric.version)
  store = addEvaluation(store, 1, payload, evaluationFor(ANSWER))
  store = addEvaluation(store, 1, { ...payload, answer: revised }, evaluationFor(revised))
  assert.equal(store.entries['1'].length, MAX_PER_ENTRY)
  assert.ok(findEvaluation(store, 1, payload), '원래 답변 평가가 남아 있음')
  store = addEvaluation(store, 1, payload, evaluationFor(ANSWER, { meta: { n: 2 } }))
  assert.equal(store.entries['1'].length, 2)
  assert.equal(findEvaluation(store, 1, payload).meta.n, 2)
  const third = revised + ' 세 번째'
  store = addEvaluation(store, 1, { ...payload, answer: third }, evaluationFor(third))
  assert.equal(store.entries['1'].length, 2)
  assert.equal(findEvaluation(store, 1, { ...payload, answer: revised }), null, '가장 오래된 것은 밀려남')
  store = withoutEntry(store, 1)
  assert.deepEqual(store.entries, {})
})

test('근거 평가 저장: 루브릭 버전이 다르거나 손상되면 비우고, 답변과 맞지 않는 평가는 쓰지 않음', () => {
  assert.deepEqual(readEvaluationStore('{"version":1,"rubricVersion":"old","entries":{}}', rubric.version).rubricVersion, rubric.version)
  assert.deepEqual(readEvaluationStore('{깨짐', rubric.version).entries, {})
  assert.deepEqual(readEvaluationStore(null, rubric.version).entries, {})
  assert.equal(isUsableEvaluation(evaluationFor(ANSWER), ANSWER, rubric.version), true)
  assert.equal(isUsableEvaluation(evaluationFor(ANSWER), ANSWER + '!', rubric.version), false)
  assert.equal(isUsableEvaluation(evaluationFor(ANSWER, { answerHash: '00000000' }), ANSWER, rubric.version), false)
  assert.equal(isUsableEvaluation(evaluationFor(ANSWER, { rubricVersion: 'x' }), ANSWER, rubric.version), false)
  assert.equal(isUsableEvaluation(evaluationFor(ANSWER, { item: { status: 'failed' } }), ANSWER, rubric.version), false)
})

// 안내 문구 점검: 확인하지 않은 약속·법적 준수 주장·자격·권위 표현을 쓰지 않습니다.
const BANNED = ['안전해요', '안전합니다', '안전하게', '암호화', '저장하지 않', '저장 안 해', '저장되지 않', '삭제됩니다', '준수', '법적', '개인정보보호법', '보호법', 'GDPR', '완벽', '보장', '전문가 검증', '인사담당자', '공인', '정확도']
const FILES = [
  '../src/components/resume/PrivacyInfoDialog.vue',
  '../src/components/resume/ResumePrivacyNotice.vue',
  '../src/components/evaluation/ResumeEvidenceCard.vue',
  '../src/services/piiDetect.mjs'
]

test('개인정보 안내·근거 평가 문구에 확인하지 않은 약속이나 법적·권위 주장이 없다', () => {
  for (const file of FILES) {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8')
    for (const word of BANNED) assert.ok(!text.includes(word), `${file}에 "${word}"`)
  }
  const dialog = readFileSync(new URL('../src/components/resume/PrivacyInfoDialog.vue', import.meta.url), 'utf8')
  assert.ok(dialog.includes('외부 서비스의 정책이 적용돼요'), 'OpenAI 쪽 보관은 단정하지 않음')
  assert.ok(dialog.includes('데모에서는 입력 내용이 어디로도 전송되지 않아요'))
  for (const heading of ['전송하는 내용', '전송 대상과 목적', '저장 위치', '삭제 방법', '베타 안내']) assert.ok(dialog.includes(heading), heading)
})
