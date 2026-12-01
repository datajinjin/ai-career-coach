/*
 * 짧은 문자열 해시 (FNV-1a 32비트, UTF-16 코드 단위)
 * 서버(backend/rubric/resumeEvaluationCore.cjs의 textHash)와 같은 값을 냅니다.
 * 보안용이 아니라 "같은 글인지" 확인하는 용도입니다.
 * 이 파일은 Node 테스트(front/tests)에서도 불러 쓰므로 다른 모듈을 import하지 않습니다.
 */
export function textHash(value) {
  let hash = 0x811c9dc5
  const text = typeof value === 'string' ? value : ''
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}
