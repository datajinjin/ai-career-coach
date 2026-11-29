/*
 * 데모 샘플 응답기 (자리 표시)
 *
 * 서버와 같은 형식의 응답을 샘플 데이터로 돌려주는 곳입니다.
 * 샘플 시나리오와 경로별 응답은 데모 화면 작업에서 채웁니다.
 * 지금은 데모 진입 경로가 없으므로 실제로 호출되지 않습니다.
 */
export async function demoFetch() {
  return new Response(
    JSON.stringify({ success: false, message: '데모 샘플 데이터가 아직 준비되지 않았어요.' }),
    { status: 503, headers: { 'Content-Type': 'application/json' } }
  )
}
