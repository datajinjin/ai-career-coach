import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compareAttempts, isNearDuplicate, deltaLabel, nextFocus, SMALL_CHANGE_POINTS } from '../src/services/retryCompare.mjs'
import { MAX_RETRIES, emptyRetryStore, addAttempt, remainingRetries, isValidRetryStore, attemptsFor } from '../src/services/retryStore.mjs'

const rubric = JSON.parse(readFileSync(new URL('../src/data/interviewRubric.json', import.meta.url), 'utf8'))
const ev = [{ text: '근거', start: 0, end: 2 }]
const c = (id, level, evidence = []) => ({ id, level, evidence, missing: [], reason: id + ' 이유', nextStep: id + ' 다음' })
const item = levels => ({ status: 'done', excluded: false, criteria: Object.entries(levels).map(([id, v]) => Array.isArray(v) ? c(id, v[0], v[1] ? ev : []) : c(id, v)), star: null })

test('+2점 이상이면 올랐어요, 근거 있는 상승만 올라감', () => {
  const r = compareAttempts(
    item({ relevance: '좋음', specificity: '보완 필요', ownership: '보완 필요', result: '보완 필요', jobFit: '보통' }),
    item({ relevance: '좋음', specificity: ['좋음', true], ownership: ['좋음', true], result: ['보통', true], jobFit: ['좋음', true] }), rubric)
  assert.equal(r.first.points, 3); assert.equal(r.second.points, 9); assert.equal(r.delta, 6)
  assert.equal(r.kind, 'improved'); assert.equal(r.upCount, 4)
  assert.ok(r.summary.startsWith('+6점 올랐어요'))
  assert.equal(deltaLabel(r), '+6점')
  assert.equal(r.criteria.find(x => x.id === 'relevance').change, 'same')
})

test('±1점은 변화 작음 (오르거나 내려도)', () => {
  const up1 = compareAttempts(item({ relevance: '보통', jobFit: '보통' }), item({ relevance: ['좋음', true], jobFit: ['보통', true] }), rubric)
  assert.equal(up1.delta, 1); assert.equal(up1.kind, 'small'); assert.equal(deltaLabel(up1), '+1점(변화 작음)')
  assert.ok(up1.summary.includes('실력 변화로 보기 어려워요'))
  const down1 = compareAttempts(item({ relevance: '좋음', jobFit: '보통' }), item({ relevance: ['보통', true], jobFit: ['보통', true] }), rubric)
  assert.equal(down1.kind, 'small'); assert.equal(deltaLabel(down1), '-1점(변화 작음)')
  assert.equal(SMALL_CHANGE_POINTS, 1)
})

test('0점·-2점 이하는 오르지 않음 + 다음에 집중할 기준', () => {
  const same = compareAttempts(item({ relevance: '좋음', result: '보완 필요' }), item({ relevance: ['좋음', true], result: '보완 필요' }), rubric)
  assert.equal(same.kind, 'notImproved'); assert.ok(same.summary.includes('오르지 않았어요'))
  assert.equal(same.focus.id, 'result'); assert.equal(same.focus.nextStep, 'result 다음')
  const down2 = compareAttempts(item({ relevance: '좋음', jobFit: '좋음' }), item({ relevance: ['보통', true], jobFit: ['보통', true] }), rubric)
  assert.equal(down2.delta, -2); assert.equal(down2.kind, 'notImproved'); assert.equal(down2.downCount, 2)
})

test('근거 없이 수준만 오르면 같음(판정만 달라짐)', () => {
  const r = compareAttempts(item({ relevance: '보통', jobFit: '보통', result: '보통' }), item({ relevance: ['좋음', false], jobFit: ['좋음', true], result: ['좋음', true] }), rubric)
  const rel = r.criteria.find(x => x.id === 'relevance')
  assert.equal(rel.change, 'same'); assert.equal(rel.levelOnly, true)
  assert.equal(r.upCount, 2)
})

test('판단 보류가 있으면 기준은 비교할 수 없음, 판정 수가 다르면 점수 비교 제한', () => {
  const r = compareAttempts(item({ relevance: '좋음', result: '판단 보류' }), item({ relevance: ['좋음', true], result: ['좋음', true] }), rubric)
  assert.equal(r.criteria.find(x => x.id === 'result').change, 'unknown')
  assert.equal(r.kind, 'limited'); assert.equal(deltaLabel(r), '점수 비교 제한')
  assert.equal(r.criteria.find(x => x.id === 'ownership').change, 'unknown', '양쪽에 없는 기준은 판단 보류로 보고 비교할 수 없음')
  const na = compareAttempts({ criteria: [c('ownership', '해당 없음')] }, { criteria: [c('ownership', '해당 없음')] }, rubric)
  assert.equal(na.criteria.find(x => x.id === 'ownership').change, 'na')
})

test('1회차와 거의 같은 답변 판별 (공백·문장부호만 다름)', () => {
  assert.equal(isNearDuplicate('저는 결측치를, 정리했습니다.', ' 저는  결측치를 정리했습니다 '), true)
  assert.equal(isNearDuplicate('저는 결측치를 정리했습니다.', '저는 결측치 원인을 찾아 정리했습니다.'), false)
  assert.equal(isNearDuplicate('', ''), false)
})

test('nextFocus: 보완 필요 우선, 없으면 보통, 모두 좋음이면 null', () => {
  assert.equal(nextFocus(item({ relevance: '보통', ownership: '보완 필요' }), rubric).id, 'ownership')
  assert.equal(nextFocus(item({ relevance: '보통', jobFit: '보통' }), rubric).id, 'relevance')
  assert.equal(nextFocus(item({ relevance: '좋음' }), rubric), null)
})

test('재도전 기록: 문항당 3회 제한, 회차 번호, 검증', () => {
  const doneItem = item({ relevance: ['좋음', true] })
  let store = emptyRetryStore('sig', rubric.version)
  for (let i = 0; i < MAX_RETRIES; i++) store = addAttempt(store, 4, `답변 ${i}`, doneItem, 't')
  assert.deepEqual(attemptsFor(store, 4).map(a => a.attempt), [2, 3, 4])
  assert.equal(remainingRetries(store, 4), 0); assert.equal(remainingRetries(store, 5), 3)
  assert.equal(addAttempt(store, 4, '네 번째', doneItem), null)
  assert.equal(isValidRetryStore(store, 'sig', rubric.version), true)
  assert.equal(isValidRetryStore(store, 'other', rubric.version), false, '다른 면접')
  assert.equal(isValidRetryStore(store, 'sig', 'old'), false, '다른 루브릭 버전')
  assert.equal(isValidRetryStore({ ...store, questions: { 4: { attempts: [{ attempt: 3, answer: 'x', item: doneItem }] } } }, 'sig', rubric.version), false, '회차 번호 어긋남')
  assert.equal(isValidRetryStore('깨짐', 'sig', rubric.version), false)
})
