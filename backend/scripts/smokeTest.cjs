'use strict'

/*
 * AI 취업 코치 — 전체 흐름 점검 스크립트
 *
 * 실행 중인 로컬 서버(npm start)에 실제 요청을 보내
 * 면접(첫 질문 → 다음 질문 13회 → 종합 피드백)과 자소서 분석·첨삭이
 * 끝까지 동작하는지 확인합니다.
 *
 * 사용법 (backend 폴더에서, 서버를 먼저 켠 뒤 다른 터미널에서):
 *   npm run smoke                 # 음성 생성 제외
 *   npm run smoke -- --with-speech  # 면접관 음성 1회 포함
 *
 * 주의
 * - 실제 OpenAI API를 호출하므로 비용이 발생합니다.
 *   (추정: 음성 제외 약 0.03달러, 음성 1회 포함 약 0.07달러. 루브릭 평가 포함)
 * - 키(OPENAI_API_KEY)는 서버의 backend/.env에서만 읽고, 이 스크립트는 키를 출력하지 않습니다.
 * - 아래 지원자·기업 정보는 모두 가상의 예시입니다.
 * - 서버 주소를 바꾸려면 SMOKE_BASE_URL 환경변수를 지정하세요. (기본: http://localhost:PORT)
 */

require('dotenv').config()

const BASE_URL = (
  process.env.SMOKE_BASE_URL ||
  `http://localhost:${Number(process.env.PORT) || 3000}`
).replace(/\/+$/, '')

const WITH_SPEECH = process.argv.includes('--with-speech')
const REQUEST_TIMEOUT_MS = 120000

// 가상의 예시 데이터 (실제 개인정보 아님)
const SETTINGS = {
  company: '가상전자',
  position: '데이터 분석',
  personality: '차분한 분석형'
}

const SAMPLE_ANSWERS = [
  '안녕하세요. 데이터로 문제를 정의하고 해결하는 과정을 좋아하는 지원자입니다. 오늘 면접을 기대하며 왔습니다.',
  '가상전자가 제조 공정 데이터를 활용해 품질을 개선하는 방향에 공감해 지원했습니다. 제가 배운 분석 역량을 현장 문제에 적용하고 싶습니다.',
  '수업 프로젝트에서 공정 불량 데이터를 분석하며 데이터 기반 개선이 실제 비용을 줄인다는 것을 경험했고, 그 경험이 지원 동기가 되었습니다.',
  '팀 프로젝트에서 판매 데이터의 결측치가 많아 분석이 막힌 적이 있었습니다. 원인을 추적해 수집 단계의 입력 누락을 찾아 해결했습니다.',
  '저는 결측치 패턴을 정리하고 담당자와 입력 양식을 함께 수정했습니다. 분석 코드는 제가 작성했고 팀원들에게 공유했습니다.',
  '결측치 비율이 크게 줄어 분석 정확도가 높아졌고, 데이터 품질은 수집 단계부터 관리해야 한다는 점을 배웠습니다.',
  '데이터 분석 직무에서는 문제 정의와 지표 설계가 가장 중요하다고 생각합니다. 무엇을 개선할지 먼저 합의해야 분석이 의미가 있습니다.',
  '지표를 정할 때는 목표와 직접 연결되는지, 측정이 가능한지, 조작되기 쉬운지를 기준으로 검토합니다.',
  '실제 업무라면 먼저 현업 담당자와 문제를 정의하고, 작은 데이터로 가설을 검증한 뒤 범위를 넓히겠습니다.',
  '팀원과 분석 방향이 달랐을 때 각자의 근거를 표로 정리해 비교했고, 데이터로 확인한 뒤 합의했습니다.',
  '업무 우선순위가 겹치면 마감과 영향도를 기준으로 정리하고, 담당자에게 일정 조정을 빠르게 공유하겠습니다.',
  '입사 후에는 공정 데이터를 빠르게 익혀 반복 업무를 자동화하고, 품질 개선 과제에 기여하는 분석가가 되고 싶습니다.',
  '마지막으로, 데이터의 출처와 한계를 먼저 확인하는 습관으로 신뢰할 수 있는 분석을 하겠다는 점을 말씀드리고 싶습니다.'
]

const RESUME_SAMPLE = {
  company: '가상전자',
  position: '데이터 분석',
  question: '지원 동기와 입사 후 포부를 작성해 주세요.',
  answer:
    '저는 데이터로 현장의 문제를 해결하는 일에 관심이 많습니다. 수업 프로젝트에서 공정 불량 데이터를 분석하며 ' +
    '불량 원인을 좁혀 가는 과정이 흥미로웠고, 데이터 기반 개선이 실제 비용 절감으로 이어질 수 있다는 것을 배웠습니다. ' +
    '가상전자가 제조 데이터를 활용해 품질을 높이려는 방향에 공감하여 지원했습니다. 입사 후에는 공정 데이터를 빠르게 익히고, ' +
    '반복되는 집계 업무를 자동화하여 현업이 더 중요한 판단에 집중할 수 있도록 돕고 싶습니다.'
}

const results = []

function preview(text, length = 50) {
  const value = String(text || '').replace(/\s+/g, ' ').trim()
  return value.length > length ? `${value.slice(0, length)}…` : value
}

async function post(path, payload, { expectJson = true } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  const started = Date.now()
  try {
    const response = await fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal
    })
    const ms = Date.now() - started
    if (!expectJson) {
      const buffer = Buffer.from(await response.arrayBuffer())
      return { ok: response.ok, status: response.status, ms, buffer, type: response.headers.get('content-type') || '' }
    }
    let data = null
    try {
      data = await response.json()
    } catch {
      data = null
    }
    return { ok: response.ok && data && data.success !== false, status: response.status, ms, data }
  } catch (error) {
    const reason = error.name === 'AbortError'
      ? `${REQUEST_TIMEOUT_MS / 1000}초 안에 응답이 없음`
      : `서버에 연결하지 못함 (${error.message})`
    return { ok: false, status: 0, ms: Date.now() - started, data: { message: reason } }
  } finally {
    clearTimeout(timer)
  }
}

function record(step, result, detail) {
  const mark = result.ok ? '성공' : '실패'
  const message = result.ok
    ? detail
    : `HTTP ${result.status} · ${result.data?.message || result.data?.error || '응답 형식 오류'}`
  results.push({ step, ok: result.ok, ms: result.ms })
  console.log(`[${mark}] ${step} (${(result.ms / 1000).toFixed(1)}초) ${message || ''}`)
  return result.ok
}

async function checkServer() {
  const started = Date.now()
  try {
    const response = await fetch(`${BASE_URL}/`)
    const data = await response.json()
    const ok = response.ok && data.success !== false
    record('서버 상태', { ok, status: response.status, ms: Date.now() - started, data }, `총 질문 ${data.totalQuestions ?? '?'}개`)
    return ok
  } catch (error) {
    record('서버 상태', { ok: false, status: 0, ms: Date.now() - started, data: { message: `서버에 연결하지 못함: ${BASE_URL} (npm start로 서버를 먼저 켜 주세요)` } })
    return false
  }
}

async function runInterview() {
  const setup = await post('/api/interview/setup', SETTINGS)
  if (!record('면접 설정', setup, '')) return

  const first = await post('/api/interview/question', SETTINGS)
  if (!record('첫 질문', first, `"${preview(first.data?.question)}"`)) return

  const total = first.data.totalQuestions || 13
  const history = []
  let question = first.data.question
  let stage = first.data.stage
  let questionNumber = first.data.questionNumber || 1
  let firstQuestionText = question

  for (let index = 0; index < total; index++) {
    const answer = SAMPLE_ANSWERS[index % SAMPLE_ANSWERS.length]
    const result = await post('/api/interview/followup', {
      ...SETTINGS,
      questionNumber,
      // 프런트엔드와 같이 최근 8개 기록만 보냅니다.
      history: history.slice(-8).map(item => ({ question: item.question, answer: item.answer })),
      question,
      answer
    })
    history.push({ stage, question, answer })

    if (result.ok && result.data.completed === true) {
      record(`${questionNumber}번 답변 → 마무리 인사`, result, `"${preview(result.data.closingMessage)}"`)
      break
    }
    const label = `${questionNumber}번 답변 → ${questionNumber + 1}번 질문`
    if (!record(label, result, result.ok ? `[${result.data.stage}] "${preview(result.data.followupQuestion)}"` : '')) return
    question = result.data.followupQuestion
    stage = result.data.stage
    questionNumber = result.data.questionNumber
  }

  if (history.length !== total) {
    record('면접 완료', { ok: false, status: 0, ms: 0, data: { message: `답변 ${history.length}개에서 끝남 (예상 ${total}개)` } })
    return
  }

  const feedback = await post('/api/interview/feedback', {
    ...SETTINGS,
    history: history.map(item => ({ stage: item.stage, question: item.question, answer: item.answer }))
  })
  record('종합 피드백', feedback, feedback.ok ? `"${preview(feedback.data.feedback?.summary)}"` : '')

  // 루브릭 평가 (아이스브레이킹 제외 12문항, 묶음 병렬)
  const evaluation = await post('/api/interview/evaluate', {
    ...SETTINGS,
    items: history.map((item, index) => ({ number: index + 1, stage: item.stage, question: item.question, answer: item.answer }))
  })
  if (evaluation.ok) {
    const items = evaluation.data.evaluation?.items || []
    const done = items.filter(item => item.status === 'done' && !item.excluded)
    const excluded = items.filter(item => item.excluded).length
    const failed = items.filter(item => item.status === 'failed').length
    const criteria = done.flatMap(item => item.criteria || []).filter(c => c.level !== '해당 없음')
    const undetermined = criteria.filter(c => c.level === '판단 보류').length
    const meta = evaluation.data.evaluation?.meta || {}
    const ok = failed === 0
    record('루브릭 평가', { ...evaluation, ok, data: { message: `실패 문항 ${failed}개` } },
      `완료 ${done.length} · 제외 ${excluded} · 실패 ${failed} · 판단 보류 ${undetermined}/${criteria.length} · 인용 검증 통과 ${meta.quotesVerified ?? '?'}/${meta.quotesReturned ?? '?'}`)
  } else {
    record('루브릭 평가', evaluation, '')
  }

  if (WITH_SPEECH) {
    const speech = await post('/api/interview/speech', {
      text: firstQuestionText,
      voiceGender: 'female',
      personality: SETTINGS.personality
    }, { expectJson: false })
    const isWav = speech.ok && speech.buffer.length > 44 && speech.buffer.toString('ascii', 0, 4) === 'RIFF'
    if (!speech.ok) {
      let message = ''
      try { message = JSON.parse(speech.buffer.toString('utf8')).message } catch { message = '' }
      record('면접관 음성 1회', { ok: false, status: speech.status, ms: speech.ms, data: { message } })
    } else {
      record('면접관 음성 1회', { ok: isWav, status: speech.status, ms: speech.ms, data: { message: 'WAV 형식이 아님' } }, `${Math.round(speech.buffer.length / 1024)}KB WAV`)
    }
  }
}

async function runResume() {
  const analysis = await post('/api/resume/analyze', RESUME_SAMPLE)
  record('자소서 분석', analysis, analysis.ok ? `기준 ${analysis.data.analysis?.criteria?.length ?? 0}개 · "${preview(analysis.data.analysis?.summary)}"` : '')

  const edit = await post('/api/resume/edit', RESUME_SAMPLE)
  record('자소서 첨삭', edit, edit.ok ? `수정 내역 ${edit.data.edit?.changes?.length ?? 0}개 · 첨삭본 ${edit.data.edit?.revisedLength ?? '?'}자` : '')

  // 자소서 근거 인용 평가 (문항 하나)
  const evaluation = await post('/api/resume/evaluate', RESUME_SAMPLE)
  if (evaluation.ok) {
    const ev = evaluation.data.evaluation || {}
    const criteria = (ev.item?.criteria || []).filter(c => c.level !== '해당 없음')
    const undetermined = criteria.filter(c => c.level === '판단 보류').length
    const meta = ev.meta || {}
    const tokens = meta.usage ? ` · 토큰 ${meta.usage.inputTokens ?? '?'}/${meta.usage.outputTokens ?? '?'}` : ''
    record('자소서 근거 평가', evaluation,
      `유형 ${ev.questionType?.label ?? '?'} · 판단 보류 ${undetermined}/${criteria.length} · 인용 검증 통과 ${meta.quotesVerified ?? '?'}/${meta.quotesReturned ?? '?'}${tokens}`)
  } else {
    record('자소서 근거 평가', evaluation, '')
  }
}

// 채용공고 역량 추출 + 공고 반영 단계 질문 1회 (예시 공고는 가상)
const POSTING_SAMPLE = [
  '가상전자 데이터 분석 신입 채용',
  '담당 업무',
  '- 공정 데이터를 정리해 불량 원인을 분석하고 개선 과제를 제안합니다.',
  '- 반복되는 집계 업무를 자동화해 현업의 보고 시간을 줄입니다.',
  '자격 요건',
  '- SQL과 Python으로 데이터를 직접 추출하고 분석할 수 있는 분',
  '- 분석 결과를 현업 담당자에게 쉽게 설명할 수 있는 분'
].join('\n')

async function runJobPosting() {
  const analysis = await post('/api/job-posting/analyze', { company: RESUME_SAMPLE.company, position: RESUME_SAMPLE.position, posting: POSTING_SAMPLE })
  const a = analysis.ok ? analysis.data.analysis : null
  record('채용공고 역량 추출', analysis, a ? `역량 ${a.competencies.length}개 (${a.competencies.map(c => c.name).join(', ')}) · 인용 검증 ${a.meta.quotesVerified}/${a.meta.quotesReturned}` : '')
  if (!a?.competencies.length) return
  const followup = await post('/api/interview/followup', {
    company: RESUME_SAMPLE.company, position: RESUME_SAMPLE.position, personality: '차분한 분석형',
    question: '앞 질문에 답해 주시겠어요?', answer: '공정 데이터를 정리해 불량 원인을 찾은 프로젝트를 진행했습니다.',
    questionNumber: 6, history: [], jobContext: { competencies: a.competencies }
  })
  record('공고 반영 질문(직무 전문성)', followup, followup.ok ? `근거 ${followup.data.basis ? `확인 "${preview(followup.data.basis.text)}"` : '확인하지 못함'}` : '')
}

async function main() {
  console.log(`AI 취업 코치 전체 흐름 점검 — 서버: ${BASE_URL}${WITH_SPEECH ? ' (음성 1회 포함)' : ' (음성 제외)'}`)
  console.log('실제 OpenAI API를 호출하므로 소액의 비용이 발생합니다.\n')

  if (!(await checkServer())) {
    process.exitCode = 1
    return
  }
  await runInterview()
  await runResume()
  await runJobPosting()

  const failed = results.filter(item => !item.ok)
  const totalSeconds = results.reduce((sum, item) => sum + item.ms, 0) / 1000
  console.log(`\n결과: ${results.length - failed.length}/${results.length} 단계 성공 · 총 ${totalSeconds.toFixed(1)}초`)
  if (failed.length) {
    console.log('실패한 단계와 서버 터미널의 "OpenAI 오류:" 줄을 함께 확인해 주세요.')
    console.log('  401 → 키 문제 / 404·모델 관련 → 모델명 문제 / 429 → 사용 한도·결제 문제일 가능성이 큽니다.')
    console.log('  500·503이고 서버 로그에 "OPENAI_API_KEY가 설정되지 않았습니다"가 있으면 backend/.env에 키가 없는 것입니다.')
    process.exitCode = 1
  }
}

main()
