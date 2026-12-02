/*
 * 개인정보로 보이는 형태 감지 (브라우저 안에서만 실행, 서버로 보내지 않음)
 *
 * - 전화번호(휴대전화·지역번호), 이메일 주소, 주민등록번호 형태를 찾습니다.
 * - 찾은 값은 돌려주지 않고 종류만 돌려줍니다. 입력을 막지 않고 안내에만 씁니다.
 * - 형태만 보는 규칙이라 실제 개인정보가 아닌 숫자도 걸릴 수 있고, 다른 형태는 놓칠 수 있습니다.
 * 이 파일은 Node 테스트(front/tests)에서도 불러 쓰므로 다른 모듈을 import하지 않습니다.
 */
const PATTERNS = {
  phone: [
    /(?<!\d)01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/,
    /(?<!\d)0(?:2|[3-6][1-5])[-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/
  ],
  email: [/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/],
  rrn: [/(?<!\d)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\s?-?\s?[1-4]\d{6}(?!\d)/]
}

export const PII_LABELS = { phone: '전화번호', email: '이메일 주소', rrn: '주민등록번호' }

// 찾은 종류 목록: ['phone', 'email', 'rrn'] 중 일부 (순서 고정)
export function detectPersonalInfo(...texts) {
  const text = texts.filter(value => typeof value === 'string').join('\n')
  if (!text) return []
  return Object.keys(PATTERNS).filter(kind => PATTERNS[kind].some(pattern => pattern.test(text)))
}

export function personalInfoMessage(kinds, variant = 'default') {
  if (!kinds.length) return ''
  const names = kinds.map(kind => PII_LABELS[kind]).join('·')
  if (variant === 'posting') {
    return `공고에 ${names}로 보이는 내용이 있어요. 역량 분석에는 필요 없으니 지우고 붙여도 돼요. (이 확인은 브라우저 안에서만 해요)`
  }
  return `${names}로 보이는 내용이 있어요. 꼭 필요하지 않다면 지워 주세요. (이 확인은 브라우저 안에서만 해요)`
}
