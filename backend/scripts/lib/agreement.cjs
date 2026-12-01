'use strict'

/*
 * 판정 일치도 계산 (네트워크·파일 접근 없음, 테스트에서 그대로 씀)
 *
 * - 비교에 쓰는 수준: 보완 필요(0) < 보통(1) < 좋음(2). 판단 보류·해당 없음·빈칸은 비교에서 뺍니다.
 * - 일치율: 두 판정이 같은 비율
 * - 가중 카파(이차 가중): 순서가 있는 세 수준에서, 우연히 맞을 만큼을 뺀 일치 정도. 1이면 완전 일치, 0이면 우연 수준.
 *   κ = 1 − Σ w·관측 / Σ w·기대,  w(i, j) = (i − j)² / (k − 1)²
 *   기대 분포가 한 수준에 몰려 분모가 0이면 계산할 수 없어 null을 돌려줍니다.
 */

const ORDINAL = { '보완 필요': 0, 보통: 1, 좋음: 2 }
const K = 3

const isJudged = level => Object.prototype.hasOwnProperty.call(ORDINAL, level)

function weightedKappa(pairs) {
  const usable = pairs.filter(([a, b]) => isJudged(a) && isJudged(b))
  const n = usable.length
  if (!n) return null
  const observed = Array.from({ length: K }, () => new Array(K).fill(0))
  const rowTotals = new Array(K).fill(0)
  const colTotals = new Array(K).fill(0)
  for (const [a, b] of usable) {
    const i = ORDINAL[a]
    const j = ORDINAL[b]
    observed[i][j]++
    rowTotals[i]++
    colTotals[j]++
  }
  let weightedObserved = 0
  let weightedExpected = 0
  for (let i = 0; i < K; i++) {
    for (let j = 0; j < K; j++) {
      const weight = ((i - j) ** 2) / ((K - 1) ** 2)
      weightedObserved += weight * observed[i][j]
      weightedExpected += weight * (rowTotals[i] * colTotals[j]) / n
    }
  }
  if (weightedExpected === 0) return null
  return 1 - weightedObserved / weightedExpected
}

function compare(pairs) {
  const usable = pairs.filter(([a, b]) => isJudged(a) && isJudged(b))
  const same = usable.filter(([a, b]) => a === b).length
  return {
    pairs: usable.length,
    excluded: pairs.length - usable.length,
    agreement: usable.length ? same / usable.length : null,
    weightedKappa: weightedKappa(usable)
  }
}

// 여러 번 평가한 판정 중 가장 많이 나온 판정 (동률이면 null: 다수 판정 없음)
function majority(levels) {
  const counts = {}
  for (const level of levels) counts[level] = (counts[level] || 0) + 1
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1])
  if (!sorted.length || (sorted[1] && sorted[1][1] === sorted[0][1])) return null
  return sorted[0][0]
}

// 따옴표·쉼표·줄바꿈을 처리하는 작은 CSV 파서 (첫 줄은 머리글)
function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  const source = String(text || '').replace(/^﻿/, '')
  for (let index = 0; index < source.length; index++) {
    const char = source[index]
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') { field += '"'; index++ } else if (char === '"') quoted = false
      else field += char
    } else if (char === '"') quoted = true
    else if (char === ',') { row.push(field); field = '' } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index++
      row.push(field); rows.push(row); row = []; field = ''
    } else field += char
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row) }
  const [header = [], ...body] = rows.filter(r => r.some(cell => cell.trim() !== ''))
  return body.map(cells => Object.fromEntries(header.map((name, i) => [name.trim(), (cells[i] || '').trim()])))
}

const csvCell = value => (/[",\n\r]/.test(String(value)) ? `"${String(value).replace(/"/g, '""')}"` : String(value))
const toCsv = (header, rows) => [header.join(','), ...rows.map(row => header.map(name => csvCell(row[name] ?? '')).join(','))].join('\n') + '\n'

module.exports = { ORDINAL, isJudged, weightedKappa, compare, majority, parseCsv, toCsv }
