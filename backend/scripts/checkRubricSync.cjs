'use strict'
// 백엔드와 프런트의 루브릭 정의(JSON)가 같은지 확인합니다.
// 기준을 바꿀 때는 backend/rubric/interviewRubric.json을 고친 뒤
// front/src/data/interviewRubric.json에 그대로 복사하세요.
const fs = require('fs')
const path = require('path')

const backendFile = path.join(__dirname, '..', 'rubric', 'interviewRubric.json')
const frontFile = path.join(__dirname, '..', '..', 'front', 'src', 'data', 'interviewRubric.json')

if (!fs.existsSync(frontFile)) {
  console.log('프런트 루브릭 파일이 없어 비교를 건너뜁니다:', frontFile)
  process.exit(0)
}
const same = fs.readFileSync(backendFile, 'utf8') === fs.readFileSync(frontFile, 'utf8')
if (!same) {
  console.error('루브릭 정의가 서로 달라요. backend/rubric/interviewRubric.json을 front/src/data/interviewRubric.json에 복사해 주세요.')
  process.exit(1)
}
console.log('루브릭 정의가 백엔드와 프런트에서 같아요.')
