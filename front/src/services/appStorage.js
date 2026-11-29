/*
 * 브라우저 저장소 이음새
 *
 * - 실제 모드: window.localStorage / window.sessionStorage 자체를 돌려줍니다.
 *   (키·값·예외 동작이 기존 직접 호출과 완전히 같습니다)
 * - 데모 모드: 같은 키 이름을 쓰되, 탭 단위 저장소(sessionStorage)에
 *   데모 전용 접두사를 붙여 보관합니다. 실제 저장 키에는 쓰지 않으며,
 *   데모 종료나 탭 닫기 때 사라집니다.
 */
import { DEMO_STORAGE_PREFIX, isDemoMode } from '../demo/demoMode.js'

function prefixedStorage(scope) {
  const prefix = `${DEMO_STORAGE_PREFIX}${scope}:`
  return {
    getItem(key) {
      return window.sessionStorage.getItem(prefix + key)
    },
    setItem(key, value) {
      window.sessionStorage.setItem(prefix + key, value)
    },
    removeItem(key) {
      window.sessionStorage.removeItem(prefix + key)
    }
  }
}

const demoLocal = prefixedStorage('local')
const demoSession = prefixedStorage('session')

// 기존 localStorage 자리
export function appLocalStorage() {
  return isDemoMode() ? demoLocal : window.localStorage
}

// 기존 sessionStorage 자리
export function appSessionStorage() {
  return isDemoMode() ? demoSession : window.sessionStorage
}
