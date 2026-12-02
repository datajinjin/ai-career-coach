/*
 * 데모 샘플 응답기
 *
 * services/apiFetch.js 가 데모 모드에서 호출합니다. 네트워크를 쓰지 않고,
 * 서버와 같은 경로·같은 형식의 응답(Response)을 샘플 시나리오로 만들어 돌려줍니다.
 * 사용자가 보낸 요청 본문은 어디에도 전송·저장하지 않으며, 응답을 고르는 데만 씁니다.
 */
import rubric from '../data/interviewRubric.json'
import { buildDemoEvaluationItem, loadDemoScenario, seedDemoIndicators } from './demoData.js'
import { JOB_POSTING_STAGES } from '../services/jobPostingStore.mjs'

// 로딩 상태가 보이도록 짧게 기다립니다.
export const DEMO_RESPONSE_DELAY_MS = 450

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  })
}

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('The operation was aborted.', 'AbortError'))
      return
    }
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(new DOMException('The operation was aborted.', 'AbortError'))
    }, { once: true })
  })
}

function readBody(init) {
  try {
    return typeof init?.body === 'string' ? JSON.parse(init.body) : {}
  } catch {
    return {}
  }
}

function apiPath(input) {
  const raw = typeof input === 'string' || input instanceof URL ? String(input) : input?.url || ''
  const pathname = new URL(raw, window.location.href).pathname
  const index = pathname.indexOf('/api/')
  return index >= 0 ? pathname.slice(index) : pathname
}

function findResumeEntry(scenario, body) {
  const entries = scenario.resume.entries
  return entries.find(item => item.question === body.question) ||
    entries.find(item => item.answer === body.answer) ||
    entries[0]
}

const NOT_IN_DEMO = '이 기능은 아직 데모에 준비되어 있지 않아요.'

export async function demoFetch(input, init = {}) {
  const scenario = await loadDemoScenario()
  const path = apiPath(input)
  const body = readBody(init)

  await wait(DEMO_RESPONSE_DELAY_MS, init.signal)

  const interview = scenario.interview
  const { company, position, personality } = interview.settings

  switch (path) {
    case '/api/interview/setup':
      return json(200, {
        success: true,
        message: '면접 설정을 확인했어요.',
        interview: { company, position, personality }
      })

    case '/api/interview/question': {
      const first = interview.turns[0]
      // 카메라 없이 리포트의 자세·표정 지표를 보여 주기 위한 샘플 요약
      try {
        seedDemoIndicators(scenario)
      } catch {
        // 저장 공간을 쓸 수 없어도 면접은 진행합니다.
      }
      return json(200, {
        success: true,
        completed: false,
        questionNumber: 1,
        totalQuestions: interview.totalQuestions,
        stage: first.stage,
        question: first.question
      })
    }

    case '/api/interview/followup': {
      const number = Number(body.questionNumber)
      if (!Number.isInteger(number) || number < 1 || number > interview.totalQuestions) {
        return json(400, { success: false, message: '면접 진행 정보가 올바르지 않아요. 다시 시도해 주세요.' })
      }
      if (number === interview.totalQuestions) {
        return json(200, {
          success: true,
          completed: true,
          totalQuestions: interview.totalQuestions,
          stage: '면접 종료',
          closingMessage: interview.closingMessage,
          followupQuestion: interview.closingMessage
        })
      }
      const next = interview.turns.find(item => item.number === number + 1)
      // 채용공고 역량을 확정했고 공고 반영 단계면 샘플 근거를 함께 돌려줍니다. (서버와 같은 응답 형식)
      const jobPosting = scenario.target?.jobPosting
      const jobStage = Boolean(body.jobContext && jobPosting && JOB_POSTING_STAGES.includes(next.stage))
      return json(200, {
        success: true,
        completed: false,
        questionNumber: next.number,
        totalQuestions: interview.totalQuestions,
        stage: next.stage,
        followupQuestion: next.question,
        ...(jobStage ? { basis: jobPosting.bases?.[next.number] || null } : {})
      })
    }

    case '/api/interview/feedback':
      return json(200, interview.feedback)

    case '/api/interview/evaluate': {
      // 요청한 답변과 같은 샘플 답변의 평가로 응답을 조립합니다. (1회차·2회차 모두 같은 방식)
      const requested = Array.isArray(body.items) ? body.items : []
      if (!requested.length) {
        return json(400, { success: false, message: '평가할 답변이 올바르지 않아요.' })
      }
      // 채용공고 역량을 보냈으면 서버처럼 평가 대상 문항에 연결된 역량 id를 더합니다(확정 역량에 있는 id만).
      const linked = scenario.target?.jobPosting?.linked || {}
      const contextIds = Array.isArray(body.jobContext?.competencies) ? body.jobContext.competencies.map(c => c.id) : null
      const items = requested
        .map(item => buildDemoEvaluationItem(scenario, rubric, item))
        .map(item => (contextIds && !item.excluded
          ? { ...item, linkedCompetency: contextIds.includes(linked[item.number]) ? linked[item.number] : null }
          : item))
        .sort((a, b) => a.number - b.number)
      const quotes = items.reduce((sum, item) => sum + (item.criteria || []).reduce((n, c) => n + c.evidence.length, 0), 0)
      return json(200, {
        success: true,
        evaluation: {
          version: 1,
          rubricVersion: rubric.version,
          items,
          meta: { quotesReturned: quotes, quotesVerified: quotes }
        }
      })
    }

    case '/api/interview/retry':
      return interview.retry
        ? json(200, interview.retry)
        : json(501, { success: false, message: NOT_IN_DEMO })

    case '/api/interview/speech':
      return json(501, { success: false, message: '데모에서는 면접관 음성을 제공하지 않아요.' })

    case '/api/resume/analyze': {
      const entry = findResumeEntry(scenario, body)
      const response = scenario.resume.analyze[entry.id]
      return response
        ? json(200, response)
        : json(501, { success: false, error: NOT_IN_DEMO })
    }

    case '/api/resume/edit': {
      const entry = findResumeEntry(scenario, body)
      const response = scenario.resume.edit[entry.id]
      return response
        ? json(200, response)
        : json(501, { success: false, error: NOT_IN_DEMO })
    }

    // 채용공고 핵심 역량 추출: 샘플 공고와 같을 때만 샘플 결과를 돌려줍니다. (인용 위치가 샘플 공고 기준이기 때문)
    case '/api/job-posting/analyze': {
      const jobPosting = scenario.target?.jobPosting
      if (!jobPosting) return json(501, { success: false, message: NOT_IN_DEMO })
      if (typeof body.posting !== 'string' || body.posting.trim() !== jobPosting.text.trim()) {
        return json(400, { success: false, message: '데모에서는 샘플 공고만 분석할 수 있어요.' })
      }
      return json(200, jobPosting.analyze)
    }

    // 자기소개서 근거 인용 평가: 샘플 답변과 같을 때만 샘플 평가를 돌려줍니다. (근거 위치가 샘플 답변 기준이기 때문)
    case '/api/resume/evaluate': {
      const entry = findResumeEntry(scenario, body)
      const response = scenario.resume.evaluate?.[entry.id]
      if (!response) return json(501, { success: false, message: NOT_IN_DEMO })
      if (typeof body.answer !== 'string' || body.answer.trim() !== entry.answer.trim()) {
        return json(400, { success: false, message: '데모에서는 샘플 답변만 근거 평가를 보여 드려요.' })
      }
      return json(200, response)
    }

    default:
      return json(404, { success: false, message: NOT_IN_DEMO, error: NOT_IN_DEMO })
  }
}
