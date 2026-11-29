/*
 * 백엔드 요청 이음새
 *
 * - 실제 모드: window.fetch를 같은 인자 그대로 호출합니다. (기존 fetch 호출과 동일)
 * - 데모 모드: 네트워크를 쓰지 않고 샘플 응답기(demo/demoResponder.js)가
 *   서버와 같은 형식의 응답(Response)을 돌려줍니다.
 */
import { isDemoMode } from '../demo/demoMode.js'

export async function apiFetch(input, init) {
  if (isDemoMode()) {
    const { demoFetch } = await import(/* webpackChunkName: "demo" */ '../demo/demoResponder.js')
    return demoFetch(input, init)
  }
  return window.fetch(input, init)
}
