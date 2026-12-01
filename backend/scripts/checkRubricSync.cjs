'use strict'
// 백엔드와 프런트의 루브릭 정의(JSON)가 같은지 확인합니다.
// 기준을 바꿀 때는 backend/rubric/<이름>.json을 고친 뒤
// front/src/data/<이름>.json에 그대로 복사하세요.
const fs = require('fs')
const path = require('path')

const NAMES = ['interviewRubric.json', 'resumeRubric.json']
let failed = false

for (const name of NAMES) {
  const backendFile = path.join(__dirname, '..', 'rubric', name)
  const frontFile = path.join(__dirname, '..', '..', 'front', 'src', 'data', name)
  if (!fs.existsSync(frontFile)) {
    console.log('프런트 루브릭 파일이 없어 비교를 건너뜁니다:', frontFile)
    continue
  }
  if (fs.readFileSync(backendFile, 'utf8') !== fs.readFileSync(frontFile, 'utf8')) {
    console.error(`루브릭 정의가 서로 달라요. backend/rubric/${name}을 front/src/data/${name}에 복사해 주세요.`)
    failed = true
  } else {
    console.log(`${name}: 백엔드와 프런트에서 같아요.`)
  }
}
process.exit(failed ? 1 : 0)
