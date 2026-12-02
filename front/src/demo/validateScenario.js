/*
 * 데모 샘플 시나리오 형식 검사
 *
 * 샘플이 서버 응답 형식과 화면 쪽 검증 규칙을 지키는지 확인합니다.
 * (테스트에서 사용합니다. 앱 실행 중에는 쓰지 않습니다)
 * 오류 메시지 배열을 돌려주며, 빈 배열이면 통과입니다.
 */
const ASSESSMENTS = ['좋음', '보통', '보완 필요']
const isText = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max

// rubric: front/src/data/interviewRubric.json (평가 샘플 검사에 사용)
// resumeRubric: front/src/data/resumeRubric.json (자기소개서 근거 평가 샘플 검사에 사용)
export function validateScenario(scenario, rubric = null, resumeRubric = null) {
  const errors = []
  const check = (condition, message) => { if (!condition) errors.push(message) }

  check(scenario?.schemaVersion === 1, 'schemaVersion은 1이어야 해요')
  check(['handwritten', 'captured'].includes(scenario?.meta?.source), 'meta.source는 handwritten 또는 captured')
  check(isText(scenario?.target?.company, 100) && isText(scenario?.target?.position, 100), 'target.company·position')

  // 자기소개서
  const entries = scenario?.resume?.entries || []
  check(entries.length > 0, '자기소개서 문항이 있어야 해요')
  entries.forEach(entry => {
    check(isText(entry.question, 1500), `문항 ${entry.id}: 질문 길이`)
    check(entry.answer.length >= 50 && entry.answer.length <= 5000, `문항 ${entry.id}: 답변은 50~5,000자 (첨삭 기준)`)

    const analyze = scenario.resume.analyze?.[entry.id]
    check(analyze?.success === true && analyze.analysis, `문항 ${entry.id}: analyze 응답`)
    if (analyze?.analysis) {
      const a = analyze.analysis
      check(isText(a.summary, 5000), `문항 ${entry.id}: 분석 요약`)
      check(Array.isArray(a.criteria) && a.criteria.length === 4, `문항 ${entry.id}: 평가 기준 4개`)
      ;(a.criteria || []).forEach(c => check(ASSESSMENTS.includes(c.assessment), `문항 ${entry.id}: 기준 "${c.name}" 평가 값`))
      ;(a.improvements || []).forEach(item => check(!item.original || entry.answer.includes(item.original), `문항 ${entry.id}: 개선점 인용이 원문에 없음 → "${item.original}"`))
      check(Array.isArray(a.strengths) && Array.isArray(a.questionsToClarify) && Array.isArray(a.interviewQuestions), `문항 ${entry.id}: 분석 목록 형식`)
    }

    const edit = scenario.resume.edit?.[entry.id]
    check(edit?.success === true && edit.edit, `문항 ${entry.id}: edit 응답`)
    if (edit?.edit) {
      const e = edit.edit
      check(isText(e.revisedAnswer, 5000), `문항 ${entry.id}: 첨삭본`)
      check(e.originalLength === entry.answer.length && e.revisedLength === e.revisedAnswer.length, `문항 ${entry.id}: 글자 수 값`)
      ;(e.changes || []).forEach(change => {
        check(entry.answer.includes(change.original), `문항 ${entry.id}: 수정 내역 원문 인용이 원문에 없음 → "${change.original}"`)
        check(e.revisedAnswer.includes(change.revised), `문항 ${entry.id}: 수정 내역 수정문이 첨삭본에 없음 → "${change.revised}"`)
      })
    }
  })

  // 자기소개서 근거 인용 평가 (W5)
  if (resumeRubric) {
    const ids = resumeRubric.criteria.map(item => item.id)
    const levels = resumeRubric.levels.map(item => item.label)
    entries.forEach(entry => {
      const label = `자소서 근거 평가 문항 ${entry.id}`
      const response = scenario.resume.evaluate?.[entry.id]
      check(response?.success === true && response.evaluation, `${label}: 응답`)
      const ev = response?.evaluation
      if (!ev) return
      const answer = entry.answer.trim()
      check(ev.rubricVersion === resumeRubric.version, `${label}: 루브릭 버전`)
      check(ev.answerLength === answer.length, `${label}: answerLength`)
      check(Array.isArray(ev.questionType?.criteria) && ev.questionType.criteria.length > 0 && isText(ev.questionType.label, 60), `${label}: 문항 유형`)
      const item = ev.item || {}
      check(item.status === 'done' && Array.isArray(item.criteria), `${label}: 평가 항목`)
      check((item.criteria || []).map(c => c.id).join() === ids.join(), `${label}: 기준 5개가 정의 순서대로`)
      ;(item.criteria || []).forEach(c => {
        const applies = ev.questionType.criteria.includes(c.id)
        check(levels.includes(c.level), `${label}: ${c.id} 수준 값`)
        check(applies ? c.level !== '해당 없음' : c.level === '해당 없음', `${label}: ${c.id} 적용 여부와 해당 없음`)
        ;(c.evidence || []).forEach(e => check(answer.slice(e.start, e.end) === e.text && e.text.length > 0, `${label}: ${c.id} 근거 위치가 원문과 다름 → "${e.text}"`))
        if (c.level === '좋음' || c.level === '보통') check((c.evidence || []).length > 0, `${label}: ${c.id} 좋음·보통은 근거 필요`)
        if (c.level === '보완 필요') check((c.evidence || []).length > 0 || (c.missing || []).length > 0, `${label}: ${c.id} 보완 필요는 근거 또는 빠진 요소 필요`)
      })
      if (ev.questionType.starApplies) {
        check(item.star && ['situation', 'task', 'action', 'result'].every(k => item.star[k]), `${label}: STAR 4요소`)
        Object.values(item.star || {}).forEach(part => { if (part?.evidence) check(answer.slice(part.evidence.start, part.evidence.end) === part.evidence.text, `${label}: STAR 근거 위치`) })
      } else {
        check(item.star === null, `${label}: STAR 비대상 문항은 star가 null`)
      }
      check(isText(item.oneFix, 300) && isText(item.rewriteTemplate, 300) && item.rewriteTemplate.includes('['), `${label}: 먼저 고칠 점·빈칸 템플릿`)
    })
  }

  // 채용공고 맞춤 질문 (W7)
  const jobPosting = scenario?.target?.jobPosting
  if (jobPosting) {
    const text = jobPosting.text.trim()
    const a = jobPosting.analyze?.analysis
    check(isText(text, 6000) && text.length >= 100, '채용공고 샘플: 100~6,000자')
    check(a && a.quality === 'ok' && a.postingLength === text.length, '채용공고 샘플: 분석 응답과 길이')
    const competencies = a?.competencies || []
    check(competencies.length >= 1 && competencies.length <= 3, '채용공고 샘플: 역량 1~3개')
    competencies.forEach(c => {
      check(/^c[1-9]$/.test(c.id) && isText(c.name, 30) && c.source === 'posting', `채용공고 샘플: 역량 ${c.id} 형식`)
      check(c.evidence.length > 0 && c.evidence.every(e => text.slice(e.start, e.end) === e.text), `채용공고 샘플: 역량 ${c.id} 인용 위치가 원문과 다름`)
    })
    ;(a?.removedSentences || []).forEach(r => check(r.end > r.start && !competencies.some(c => c.evidence.some(e => e.start < r.end && e.end > r.start)), '채용공고 샘플: 걸러낸 문장을 인용하지 않음'))
    Object.entries(jobPosting.bases || {}).forEach(([number, basis]) => {
      const turn = (scenario.interview?.turns || []).find(t => t.number === Number(number))
      check(turn && ['직무 전문성', '전문성 심화 1', '입사 후 목표'].includes(turn.stage), `채용공고 샘플: ${number}번은 공고 반영 단계`)
      const competency = competencies.find(c => c.id === basis?.competencyId)
      check(competency && text.slice(basis.start, basis.end) === basis.text && competency.evidence.some(e => basis.start >= e.start && basis.end <= e.end), `채용공고 샘플: ${number}번 근거가 역량 인용 안에 있음`)
    })
    Object.values(jobPosting.linked || {}).forEach(id => check(competencies.some(c => c.id === id), `채용공고 샘플: 연결 역량 ${id}`))
  }

  // 면접
  const interview = scenario?.interview || {}
  const turns = interview.turns || []
  check(turns.length === interview.totalQuestions, '면접 질문 수가 totalQuestions와 같아야 해요')
  turns.forEach((turn, index) => {
    check(turn.number === index + 1, `질문 ${index + 1}: 번호 순서`)
    check(isText(turn.question, 1000) && turn.question.trim().endsWith('?'), `질문 ${turn.number}: 질문은 1,000자 이내, 물음표로 끝남`)
    check(isText(turn.stage, 80), `질문 ${turn.number}: 단계 이름`)
    check(Array.isArray(turn.attempts) && turn.attempts.length >= 1, `질문 ${turn.number}: attempts`)
    ;(turn.attempts || []).forEach((attempt, i) => {
      check(attempt.attempt === i + 1, `질문 ${turn.number}: attempt 번호`)
      check(isText(attempt.answer, 2000), `질문 ${turn.number}-${attempt.attempt}: 답변은 2,000자 이내`)
      check('evaluation' in attempt, `질문 ${turn.number}-${attempt.attempt}: evaluation 자리`)
    })
  })
  check(isText(interview.closingMessage, 1000) && !interview.closingMessage.includes('?'), '마무리 인사')

  const feedback = interview.feedback?.feedback
  check(interview.feedback?.success === true && feedback, 'feedback 응답')
  if (feedback) {
    check(isText(feedback.summary, 5000) && isText(feedback.jobFit, 5000), '피드백 summary·jobFit')
    ;['strengths', 'improvements', 'practiceTips'].forEach(field => {
      const items = feedback[field]
      check(Array.isArray(items) && items.length > 0 && items.length <= 12 && items.every(item => isText(item, 2000)), `피드백 ${field}`)
    })
  }
  check('evaluation' in interview && 'retry' in interview, 'evaluation·retry 자리')
  // 재도전(W4): 데모에서 재도전할 문항에는 2회차 샘플 답변과 평가가 있어야 해요
  for (const number of interview.retry?.questions || []) {
    const second = turns.find(turn => turn.number === number)?.attempts?.[1]
    check(second && isText(second.answer, 2000), `재도전 ${number}번: 2회차 샘플 답변`)
    check(!rubric || (second && second.evaluation), `재도전 ${number}번: 2회차 샘플 평가`)
  }

  // 루브릭 평가 샘플 (W3): 인용이 답변에 그대로 있는지, 기준 id·수준 값, 적용 기준을 지키는지
  if (rubric) {
    const ids = rubric.criteria.map(item => item.id)
    const levels = ['좋음', '보통', '보완 필요', '판단 보류']
    check(interview.evaluation?.rubricVersion === rubric.version, '평가 샘플의 루브릭 버전')
    turns.forEach(turn => {
      const group = rubric.stageGroups.find(g => g.stages.includes(turn.stage)) || rubric.stageGroups.find(g => g.questionNumbers.includes(turn.number))
      ;(turn.attempts || []).forEach(attempt => {
        const ev = attempt.evaluation
        const label = `평가 ${turn.number}-${attempt.attempt}`
        if (group?.excluded) {
          check(ev === null, `${label}: 평가 제외 문항은 evaluation이 null`)
          return
        }
        check(ev && Array.isArray(ev.criteria), `${label}: 평가 샘플이 있어야 해요`)
        if (!ev) return
        const applicable = group ? group.criteria : ids
        check(applicable.every(id => ev.criteria.some(c => c.id === id)), `${label}: 적용 기준을 모두 평가`)
        ev.criteria.forEach(c => {
          check(ids.includes(c.id) && applicable.includes(c.id), `${label}: 기준 id ${c.id}`)
          check(levels.includes(c.level), `${label}: ${c.id} 수준 값`)
          ;(c.evidence || []).forEach(text => check(attempt.answer.includes(text), `${label}: ${c.id} 인용이 답변에 없음 → "${text}"`))
          if (c.level === '좋음' || c.level === '보통') check((c.evidence || []).length > 0, `${label}: ${c.id} 좋음·보통은 인용 필요`)
          if (c.level === '보완 필요') check((c.evidence || []).length > 0 || (c.missing || []).length > 0, `${label}: ${c.id} 보완 필요는 인용 또는 빠진 요소 필요`)
        })
        if (group?.starApplies) {
          check(ev.star && ['situation', 'task', 'action', 'result'].every(k => ev.star[k]), `${label}: STAR 4요소`)
          Object.values(ev.star || {}).forEach(part => { if (part?.evidence) check(attempt.answer.includes(part.evidence), `${label}: STAR 인용이 답변에 없음 → "${part.evidence}"`) })
        } else {
          check(ev.star === null, `${label}: STAR 비대상 문항은 star가 null`)
        }
        check(isText(ev.oneFix, 300) && isText(ev.rewriteTemplate, 300) && ev.rewriteTemplate.includes('['), `${label}: 먼저 고칠 점·빈칸 템플릿`)
      })
    })
  }
  check(interview.posture?.version === 1 && interview.posture.face && interview.posture.shoulders, '자세 요약 형식')
  check(interview.expression?.version === 1 && Number.isInteger(interview.expression.sampledFrames), '표정 요약 형식')

  return errors
}
