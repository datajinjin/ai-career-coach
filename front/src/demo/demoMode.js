/*
 * 데모 모드 상태
 *
 * - 데모 전용 빌드: VUE_APP_DEMO_MODE=true 로 빌드하면 항상 데모 모드입니다.
 * - 일반 빌드: enterDemoMode()를 호출했을 때만 데모 모드가 됩니다.
 *   (이 파일만으로는 화면에 아무 변화가 없습니다. 진입 버튼은 데모 화면 작업에서 추가합니다.)
 *
 * 데모 모드에서는
 * - services/apiFetch.js 가 네트워크 대신 샘플 응답기를 사용하고
 * - services/appStorage.js 가 실제 저장 키 대신 데모 전용 공간(sessionStorage, 접두사)을 사용하며
 * - 같은 출처가 아닌 fetch 요청은 이 파일의 방어 장치가 막습니다.
 */
import { ref } from 'vue'

export const DEMO_STORAGE_PREFIX = 'ai_career_coach_demo::'

const BUILD_DEMO = process.env.VUE_APP_DEMO_MODE === 'true'
const runtimeDemo = ref(false)

let originalFetch = null

export function isDemoBuild() {
  return BUILD_DEMO
}

export function isDemoMode() {
  return BUILD_DEMO || runtimeDemo.value
}

function sameOrigin(input) {
  try {
    const url = typeof input === 'string' || input instanceof URL
      ? new URL(String(input), window.location.href)
      : new URL(input.url, window.location.href)
    return url.origin === window.location.origin
  } catch {
    return false
  }
}

// 데모 중에는 같은 출처(정적 파일)가 아닌 요청을 막습니다.
function installFetchGuard() {
  if (originalFetch || typeof window === 'undefined' || typeof window.fetch !== 'function') return
  originalFetch = window.fetch
  const guarded = function guardedFetch(input, init) {
    if (!sameOrigin(input)) {
      return Promise.reject(new TypeError('데모 모드에서는 외부로 요청을 보내지 않아요.'))
    }
    return originalFetch.call(window, input, init)
  }
  window.fetch = guarded
}

function removeFetchGuard() {
  if (!originalFetch) return
  window.fetch = originalFetch
  originalFetch = null
}

// 데모 전용 저장 공간을 비웁니다. (실제 저장 키는 건드리지 않습니다)
export function clearDemoStorage() {
  try {
    const keys = []
    for (let index = 0; index < window.sessionStorage.length; index++) {
      const key = window.sessionStorage.key(index)
      if (key && key.startsWith(DEMO_STORAGE_PREFIX)) keys.push(key)
    }
    keys.forEach(key => window.sessionStorage.removeItem(key))
  } catch {
    // 저장소를 쓸 수 없는 환경에서는 지울 것도 없습니다.
  }
}

export function enterDemoMode() {
  if (isDemoMode()) return
  runtimeDemo.value = true
  installFetchGuard()
}

export function exitDemoMode() {
  if (BUILD_DEMO) return
  clearDemoStorage()
  removeFetchGuard()
  runtimeDemo.value = false
}

const DEMO_QUERY = 'demo'

function urlHasDemoFlag() {
  try {
    return new URLSearchParams(window.location.search).get(DEMO_QUERY) === '1'
  } catch {
    return false
  }
}

function urlWithDemoFlag(on) {
  const url = new URL(window.location.href)
  if (on) url.searchParams.set(DEMO_QUERY, '1')
  else url.searchParams.delete(DEMO_QUERY)
  url.hash = ''
  return url.toString()
}

// 앱 시작 시 한 번 호출합니다.
// - 데모 전용 빌드: 차단 장치 설치
// - 일반 빌드: 주소에 ?demo=1 이 있을 때만 데모 모드로 시작 (없으면 아무 일도 하지 않음)
export function initDemoMode() {
  if (BUILD_DEMO) {
    installFetchGuard()
    return
  }
  if (urlHasDemoFlag()) enterDemoMode()
}

// "데모로 체험하기": 데모 공간을 비우고 ?demo=1 로 다시 엽니다.
// (새로 불러오므로 실행 중이던 카메라·음성 등도 모두 정리됩니다)
export function startDemoSession() {
  clearDemoStorage()
  try {
    // 다시 열린 뒤 자기소개서 분석 화면부터 시작하도록 표시 (데모 공간, 한 번만 사용)
    window.sessionStorage.setItem(`${DEMO_STORAGE_PREFIX}landing`, 'resume')
  } catch {
    // 저장소를 쓸 수 없으면 홈에서 시작합니다.
  }
  window.location.assign(urlWithDemoFlag(true))
}

// "데모 종료": 데모 공간을 비우고 데모 표시 없이 다시 엽니다.
// 데모 전용 빌드에서는 종료 대신 처음부터 다시 시작합니다.
export function endDemoSession() {
  clearDemoStorage()
  window.location.assign(urlWithDemoFlag(false))
}
