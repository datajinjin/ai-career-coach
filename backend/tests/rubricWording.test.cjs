'use strict'
/*
 * 루브릭 문구 점검: 자격·권위를 내세우거나 정확도를 주장하는 표현을 쓰지 않습니다.
 * (기준은 이 서비스가 만든 베타 기준이며 외부 검토 전입니다)
 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const BANNED = ['전문가 검증', '전문가가 검증', '전문가가 만든', '검증된 기준', '인사담당자', '채용 담당자 기준', '현직자', '공인', '공식 기준', '표준 기준', '정확도', '합격 보장', '보장합니다', '보장해요']
const FILES = ['interviewRubric.json', 'resumeRubric.json'].map(name => path.join(__dirname, '..', 'rubric', name))

test('루브릭 파일에 자격·권위·정확도 주장 표현이 없다', () => {
  for (const file of FILES) {
    const text = fs.readFileSync(file, 'utf8')
    for (const word of BANNED) assert.ok(!text.includes(word), `${path.basename(file)}에 "${word}"`)
    assert.ok(text.includes('베타 기준(외부 검토 전)'), `${path.basename(file)}에 베타 표기`)
  }
})

module.exports = { BANNED }
