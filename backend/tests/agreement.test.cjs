'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { weightedKappa, compare, majority, parseCsv, toCsv } = require('../scripts/lib/agreement.cjs')

test('가중 카파: 완전 일치 1, 손으로 계산한 값과 같음, 한 수준에 몰리면 계산 불가', () => {
  assert.equal(weightedKappa([['좋음', '좋음'], ['보통', '보통'], ['보완 필요', '보완 필요']]), 1)
  // 보완 필요=0, 보통=1, 좋음=2 / (0,0) (1,1) (2,2) (0,2) → κ = 1 − 1 / 1.625
  const value = weightedKappa([['보완 필요', '보완 필요'], ['보통', '보통'], ['좋음', '좋음'], ['보완 필요', '좋음']])
  assert.ok(Math.abs(value - (1 - 1 / 1.625)) < 1e-12)
  assert.equal(weightedKappa([['좋음', '좋음'], ['좋음', '좋음']]), null)
  assert.equal(weightedKappa([]), null)
})

test('비교: 판단 보류·빈칸·다수 판정 없음은 빼고 일치율 계산', () => {
  const result = compare([['좋음', '좋음'], ['보통', '좋음'], ['판단 보류', '좋음'], [null, '보통'], ['보통', '']])
  assert.equal(result.pairs, 2)
  assert.equal(result.excluded, 3)
  assert.equal(result.agreement, 0.5)
})

test('다수 판정: 가장 많은 판정, 동률이면 null', () => {
  assert.equal(majority(['좋음', '좋음', '보통']), '좋음')
  assert.equal(majority(['좋음', '보통']), null)
  assert.equal(majority([]), null)
})

test('CSV: 따옴표·쉼표·줄바꿈·BOM을 처리하고 다시 쓸 수 있다', () => {
  const rows = [{ a: 'R1', b: '쉼표, 있음', c: '따옴표 "있음"\n줄바꿈' }]
  const text = toCsv(['a', 'b', 'c'], rows)
  assert.deepEqual(parseCsv('﻿' + text), rows)
  assert.deepEqual(parseCsv('a,b\r\n1,2\r\n\r\n'), [{ a: '1', b: '2' }])
})
