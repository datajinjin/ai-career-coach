// 데모 빌드 결과(dist-demo)에 Cloudflare Pages용 _headers 파일을 복사합니다.
const fs = require('fs')
const path = require('path')

const source = path.join(__dirname, '..', 'deploy', 'cloudflare', '_headers')
const target = path.join(__dirname, '..', 'dist-demo', '_headers')

if (!fs.existsSync(path.dirname(target))) {
  console.error('dist-demo 폴더가 없어요. 먼저 데모 빌드를 실행해 주세요.')
  process.exit(1)
}
fs.copyFileSync(source, target)
console.log('Cloudflare Pages용 _headers를 dist-demo에 복사했어요.')
