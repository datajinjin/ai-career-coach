# AI 취업 코치 (AI Career Coach)

자기소개서 분석과 AI 모의면접을 한 곳에서 진행할 수 있는 웹 애플리케이션입니다.
OpenAI API로 면접 질문·피드백·면접관 음성을 생성하고, 브라우저에서 MediaPipe로 지원자의 표정과 자세를 분석합니다.

## 주요 기능

- **자기소개서 AI 분석**: 기업·직무·문항·답변을 입력하면 요약, 평가 기준별 분석, 강점·보완점, 예상 면접 질문을 제공합니다.
- **자기소개서 AI 첨삭**: 사실관계는 그대로 두고 문장과 구성을 다듬은 수정본을 받아 원본과 나란히 비교합니다. 주요 수정 내역과 이유, 직접 보완할 내용을 함께 보여 주고, 글자 수 제한(선택)을 지정할 수 있으며, 첨삭본을 초안에 바로 반영할 수 있습니다.
- **AI 모의면접 (13단계)**: 아이스브레이킹 → 지원동기 → 경험 → 직무 전문성 → 협업 → 상황 대처 → 입사 후 목표 → 마지막 질문 순서로, 직전 답변을 반영한 꼬리 질문을 생성합니다.
- **자기소개서 연계 면접**: 분석한 자기소개서를 면접에 넘기면 `개인 경험`, `직무 전문성`, `협업과 소통` 3개 단계에서만 자기소개서 내용을 참고해 질문합니다.
- **면접관 설정**: 면접관 성격 3종(차분한 분석형, 날카로운 검증형, 친절한 코칭형) 중 하나를 고릅니다. 면접관의 성별(목소리)과 얼굴 이미지는 면접을 시작할 때 무작위로 정해지며(남녀 각 3명, AI 생성 이미지), 이어서 하는 면접에서는 같은 면접관이 유지됩니다.
- **면접관 음성(TTS)**: 질문을 한국어 음성(WAV)으로 들려줍니다.
- **음성 답변 인식**: 브라우저의 Web Speech API(`SpeechRecognition`)로 답변을 텍스트로 받아 적습니다.
- **표정·자세 분석**: 웹캠 영상에서 MediaPipe `FaceLandmarker`와 `PoseLandmarker`로 표정과 자세를 분석해 피드백합니다.
- **종합 피드백**: 면접이 끝나면 요약, 강점, 보완점, 직무 적합도, 연습 팁을 보여 줍니다.
- **답변별 루브릭 평가 (베타 기준, 외부 검토 전)**: 면접 리포트에서 답변마다 5개 기준(질문 적합성, 구체성(STAR), 본인 역할, 근거·결과, 직무 연결)을 좋음·보통·보완 필요로 판정하고, 판정마다 **내 답변에서 그대로 옮긴 근거 문장**을 표시합니다. 서버가 인용을 원문과 대조해 답변에 없는 인용은 버리고, 근거가 없는 판정은 '판단 보류'로 둡니다. 총점("기준 충족도")은 AI가 매기지 않고 공개된 공식으로 화면에서 계산합니다. 아이스브레이킹 질문은 평가하지 않습니다. 기준은 공개 자료의 일반 원칙을 바탕으로 만든 연습용 베타 기준이며, 정확도가 외부에서 검증된 것은 아닙니다. 기준 전문은 리포트의 "평가 기준 보기"에서 볼 수 있습니다.
- **자기소개서 근거 인용 평가 (베타 기준, 외부 검토 전)**: 분석 결과 화면을 열면 자동으로 5개 기준(문항 적합성, 경험 구체성, 근거·결과, 직무 연결, 구성·전달)을 좋음·보통·보완 필요로 판정하고, 판정마다 **내 자기소개서에서 그대로 옮긴 근거 문장**을 밑줄과 번호로 표시합니다. 서버가 답변을 문장으로 나눠 AI가 가리킨 문장 안에서 인용을 대조하고, 답변에 없거나 위치를 정할 수 없는 인용은 버리며 근거 없는 판정은 '판단 보류'로 둡니다. 문항 유형(지원 동기·목표, 경험, 직무 역량, 성장 과정·가치관)은 질문 문구의 낱말로 자동 분류해 적용 기준을 정합니다. 기준 충족도는 AI가 매기지 않고 공개된 공식으로 화면에서 계산합니다. 근거 평가가 나오면 기존 항목별 평가는 "간단 평가(이전 방식)"로 접혀 아래에 남고, 실패하면 지금처럼 펼쳐 보여 줍니다. 근거 평가는 5,000자까지 할 수 있습니다. 결과는 `ai_career_coach_resume_evaluation_v1`(localStorage)에 문항별로 최근 2개까지 저장해 같은 내용이면 다시 요청하지 않으며(첨삭본을 되돌리면 원래 평가가 다시 보임), 문항 삭제·초안 전체 삭제 때 함께 지워집니다. 기준 전문과 기준별 설계 근거·한계는 "기준 보기"에서 볼 수 있습니다. 기존 분석·첨삭 API와 응답 형식은 바뀌지 않습니다.
- **채용공고 맞춤 질문 (선택)**: 면접 설정에서 채용공고(100~6,000자)를 붙여 넣고 "핵심 역량 뽑기"를 누르면 AI가 역량을 최대 3개 뽑고, 역량마다 공고에서 그대로 옮긴 근거 문장을 보여 줍니다. 서버가 공고를 문장으로 나눠 인용을 원문과 대조하므로 공고에서 확인되지 않은 역량은 남지 않습니다. 사용자가 이름·설명을 고치거나 빼고 직접 추가한 뒤 **"이 역량으로 면접 질문 만들기"를 체크해야만** 반영되며(자동 확정 없음), 직무 전문성 · 전문성 심화 1 · 입사 후 목표 질문 아래에 근거가 된 공고 문장을 보여 줍니다(확정한 역량의 공고 인용 안에서만 인정). 리포트에서는 문항마다 연결된 공고 역량을 참고로 표시하며, 판정 기준과 루브릭 버전은 바뀌지 않습니다. 공고 속 AI에게 하는 지시처럼 보이는 문장은 따르지 않도록 지시하고 일부는 규칙으로 걸러 분석에서 뺍니다. **지시문 방어는 여러 겹으로 위험을 줄이지만 완전하지 않습니다.** 공고와 뽑은 역량은 `ai_career_coach_job_posting_draft_v1`("공고 지우기"로 삭제), 이번 면접의 확정 역량과 질문 근거는 `ai_career_coach_interview_job_context_v1`(면접 이어하기 때 복원, 저장 기록 삭제 때 함께 삭제)에 저장합니다. 면접 기록 형식·서명은 그대로이고, 공고를 쓰지 않으면 요청과 화면이 기존과 같습니다. 채용공고를 넣은 면접의 평가는 일관성 측정에 포함되지 않았습니다.
- **평가 신뢰성과 한계 화면**: 면접 리포트의 "이 평가는 얼마나 믿을 수 있나요?", 자기소개서 근거 평가 카드의 같은 링크, 두 "평가 기준 보기"의 "측정 결과와 한계 보기"에서 전체 화면 패널로 열립니다. 자기소개서·면접 답변·채용공고 탭마다 평가 기준 버전, 측정일·모델·기준 답변 수, 지표(순서 정확도, 반복 일치율, 판단 보류 비율, 인용 검증 통과율과 서버가 버린 인용 수, 자기소개서는 인용 재배치 비율)를 분모와 함께 보여 주고, 사전 목표는 "충족/미달" 글자와 "이 프로젝트가 측정 전에 정한 기준"이라는 각주로 표시합니다. 지표 표와 같은 높이에 측정일과 "AI가 만든 기준 답변에 대한 판정의 일관성이며 사람 평가와의 일치도가 아님"을 함께 두고, 쉬운 시험일 수 있다는 점과 재도전 ±1 기준이 제안값이라는 점 등 한계를 적습니다. 값은 `npm run eval:publish`가 만든 `front/src/data/evaluationReliability.json`에서만 읽고(손으로 적지 않음), 측정 결과가 없으면 측정 방법을 안내합니다. 사람 평가 일치도(`eval:agreement`)가 같은 측정과 비교된 경우 같은 화면에 표로 추가됩니다. 데모에서도 같은 값을 보여 주며 "데모 샘플이 아니라 실제 API로 측정한 결과"라고 밝힙니다. 새 API 호출·저장 키는 없습니다.
- **개인정보 안내**: 자기소개서 입력칸과 근거 평가 카드 아래에 "이름·연락처·주소 등 개인정보는 빼고 입력해 주세요"와 외부 AI 서비스(OpenAI) 전송 안내를 한 줄로 보여 주고, "자세히 보기"에서 전송 내용·전송 대상·목적·저장 위치·삭제 방법·베타 안내를 코드에서 확인한 사실로만 설명합니다. 전화번호·이메일·주민등록번호 형태는 **브라우저 안에서만** 감지해 안내하며(서버로 보내지 않음, 입력은 막지 않음), 형태만 보는 규칙이라 놓치거나 잘못 걸릴 수 있습니다. 데모에서는 "데모에서는 어디로도 전송되지 않아요"로 바꿔 보여 줍니다.
- **재도전 루프**: 리포트에서 문항을 골라 1회차 보완점·빈칸 템플릿을 보며 같은 질문에 다시 답하면, 그 답변 하나만 같은 기준으로 다시 평가해 1회차와 비교합니다(문항당 3회, 키보드 입력). 점수 변화는 숫자·막대·글자(▲ 올라감 / = 같음 / ▼ 내려감)로 함께 보여 줍니다. 문항 점수 차이가 **±1점 이하이면 "변화 작음"**으로 표시하는데, 이 ±1 기준은 같은 답변도 판정이 조금 달라질 수 있다는 점을 고려한 **이 프로젝트의 제안값이며 통계적으로 계산한 오차 범위가 아닙니다.** 기준별로는 수준이 오르고 새 답변에 그 기준의 근거 문장이 있을 때만 "올라감"으로 봅니다. 재도전 기록은 `interview_ai_retry_v1`에 따로 저장하며, 면접 기록·종합 피드백·1회차 평가와 기준 충족도 총점은 바뀌지 않습니다.
- **임시 저장**: 진행 중인 면접과 피드백을 `localStorage`에 저장해 새로고침해도 이어서 진행할 수 있습니다.
- **첨삭본 되돌리기**: 첨삭 결과를 초안에 반영하면 반영 직전의 원래 답변을 `ai_career_coach_resume_revision_backup_v1`(localStorage)에 문항별로 하나씩 보관하고, 결과 화면의 "되돌리기"로 복구할 수 있습니다. 보관본은 되돌리기 성공, 그 문항으로 새 분석·첨삭 시작, 초안 전체 삭제 때 정리됩니다.

## 기술 스택

| 구분 | 사용 기술 |
| --- | --- |
| 프론트엔드 | Vue 3, Vue CLI 5, Less, `@mediapipe/tasks-vision` (화면 전환은 `App.vue`에서 처리) |
| 글꼴 | Pretendard (SIL OFL 1.1) — `front/src/assets/fonts/pretendard/`에 포함, 외부 CDN 미사용 |
| 백엔드 | Node.js (18 이상), Express 4, OpenAI Node SDK, dotenv, cors |
| AI | OpenAI Responses API(질문, 피드백, 자소서 분석), Chat Completions 오디오 출력(음성 생성) |

## 프로젝트 구조

```
ai-career-coach/
├── backend/                         # Express API 서버 (포트 3000)
│   ├── server.cjs                   # ★ 실제 진입점: 면접 API, 음성 API, 자소서 라우터 연결
│   ├── routes/
│   │   ├── resumeAnalysis.cjs       # POST /api/resume/analyze — 자기소개서 분석
│   │   ├── resumeEdit.cjs           # POST /api/resume/edit — 자기소개서 첨삭
│   │   ├── resumeEvaluate.cjs       # POST /api/resume/evaluate — 자기소개서 근거 인용 평가
│   │   └── jobPosting.cjs           # POST /api/job-posting/analyze — 채용공고 핵심 역량 추출
│   ├── routes/interviewEvaluate.cjs # POST /api/interview/evaluate — 루브릭 평가
│   ├── rubric/                      # 루브릭 정의(JSON, 베타 기준)와 근거 인용 검증 로직
│   ├── eval/goldenAnswers.json      # 일관성 측정용 기준 답변 (면접, 7세트 × 3수준, 가상)
│   ├── eval/resumeGoldenAnswers.json # 일관성 측정용 기준 답변 (자기소개서, 6세트 × 3수준, 가상)
│   ├── eval/jobPostings.json        # 채용공고 측정용 가상 공고 (일반 6, 광고성 1, 지시문 1)
│   ├── eval/humanRatings.*.template.csv # 사람 평가 기록표 (일치도 비교용)
│   ├── tests/                       # 단위·통합 테스트 (npm test)
│   ├── scripts/smokeTest.cjs        # 전체 흐름 점검 스크립트 (npm run smoke)
│   ├── scripts/evalConsistency.cjs  # 루브릭 평가 일관성 측정 (npm run eval:consistency)
│   ├── scripts/evalAgreement.cjs    # AI 판정과 사람 판정 일치도 (npm run eval:agreement, API 호출 없음)
│   ├── scripts/evalPublish.cjs      # 측정 요약을 화면에 게시 (npm run eval:publish, API 호출 없음)
│   ├── scripts/evalPosting.cjs      # 채용공고 추출·맞춤 질문·평가 영향 측정 (npm run eval:posting)
│   ├── eval/published/              # 화면에 게시한 측정 요약 (커밋: resume, interview, jobPosting)
│   ├── testInterviewerVoice.cjs     # 면접관 음성 생성 테스트 스크립트 (WAV 파일 저장)
│   ├── .env.example                 # 환경변수 예시 (복사해 .env로 사용)
│   └── package.json
│
└── front/                           # Vue 3 SPA (포트 8080)
    ├── src/
    │   ├── App.vue                  # 화면 전환: 홈 → 자소서 작성 → 분석/첨삭 결과 → 면접
    │   ├── main.js
    │   ├── components/
    │   │   ├── CareerCoachHome.vue          # 홈 화면
    │   │   ├── ResumeCoachView.vue          # 자기소개서 입력
    │   │   ├── ResumeAnalysisResultView.vue # 자기소개서 분석 결과
    │   │   ├── ResumeEditView.vue           # 자기소개서 첨삭 입력 (분석과 같은 초안 사용)
    │   │   ├── ResumeEditResultView.vue     # 자기소개서 첨삭 결과 (원본/첨삭본 비교)
    │   │   ├── InterviewFlow.vue            # 면접 전체 흐름 (설정 → 면접실)
    │   │   ├── InterviewSetup.vue           # 기업·직무·면접관 설정
    │   │   ├── InterviewRoom.vue            # 질문 진행, 음성 인식, 답변 제출
    │   │   ├── InterviewerAvatar.vue        # 면접관 아바타
    │   │   ├── InterviewerVoice.vue         # 면접관 음성 재생
    │   │   ├── UserCamera.vue               # 웹캠 + MediaPipe 얼굴/자세 인식
    │   │   ├── FaceExpressionMonitor.vue    # 실시간 표정 분석
    │   │   ├── InterviewResultView.vue      # 결과 화면 (아래 3개 피드백 포함)
    │   │   ├── InterviewFeedback.vue        # AI 종합 피드백
    │   │   ├── FaceExpressionFeedback.vue   # 표정 피드백
    │   │   ├── PostureFeedback.vue          # 자세 피드백
    │   │   ├── evaluation/                  # 루브릭 평가 화면 (면접 리포트·재도전·자기소개서 근거 평가 카드)
    │   │   ├── resume/                      # 개인정보 한 줄 안내·자세히 보기
    │   │   ├── jobPosting/                  # 채용공고 맞춤 질문 (면접 설정의 선택 단계)
    │   │   └── common/                      # 공통 UI: AppHeader, AppFooter, AppButton, AppCard, AppNotice, AppEmptyState, AppConfirmDialog, AppInfoDialog
    │   ├── demo/                    # 데모 모드: 상태·샘플 응답기·샘플 시나리오
    │   ├── services/
    │   │   ├── interviewApi.js      # 백엔드 호출 공통 함수와 백엔드 주소(API_BASE_URL)
    │   │   ├── interviewDraft.js    # localStorage 임시 저장/복원
    │   │   ├── resumeRevisionBackup.js # 첨삭 반영 전 원래 답변 보관(되돌리기)
    │   │   ├── resumeEvaluation.js  # 자기소개서 근거 평가 요청·저장 (resumeEvaluationStore.mjs: 저장 형식)
    │   │   └── piiDetect.mjs        # 전화번호·이메일·주민등록번호 형태 감지 (브라우저 안에서만)
    │   ├── data/interviewers.js     # 면접관 6명 정보
    │   ├── data/*Rubric.json        # 루브릭 정의 복사본 (백엔드와 같아야 함: backend에서 npm run check:rubric)
    │   ├── assets/interviewers/     # 면접관 이미지 (WebP, 800×1000)
    │   ├── assets/fonts/pretendard/ # Pretendard 웹폰트 (SIL OFL 1.1)
    │   └── styles/                  # global.css(디자인 토큰·기본 스타일)와 화면별 스타일
    ├── .env.example                 # 환경변수 예시 (복사해 .env.local로 사용)
    ├── .env.demo                    # 데모 전용 빌드 설정 (비밀 값 없음)
    ├── deploy/cloudflare/_headers   # 데모 사이트 응답 헤더 (CSP 등)
    └── package.json
```

## 시작하기

### 1. 요구 사항

- Node.js 18 이상 (백엔드에서 내장 `fetch` 사용)
- OpenAI API 키
- 웹캠과 마이크, Chrome 계열 브라우저 (음성 인식과 MediaPipe 사용)

### 2. 백엔드 실행

```bash
cd backend
npm install
```

`backend/.env.example`을 복사해 `backend/.env`를 만들고 API 키를 넣습니다. `.env`는 `.gitignore`에 포함되어 있습니다. **키는 서버의 `.env`(또는 배포 환경의 환경변수)에만 두고 절대 커밋하지 마세요.** 프런트엔드에는 키를 넣지 않습니다.

```bash
cp .env.example .env
```

| 변수 | 필수 | 기본값 | 설명 |
| --- | --- | --- | --- |
| `OPENAI_API_KEY` | 예 | — | OpenAI API 키 |
| `PORT` | 아니요 | `3000` | 서버 포트 |
| `CORS_ORIGIN` | 아니요 | `http://localhost:8080` | 허용할 프런트엔드 주소. 여러 개면 쉼표로 구분 |
| `INTERVIEW_MODEL` | 아니요 | `gpt-6-luna` | 면접 질문·종합 피드백 모델 |
| `AUDIO_MODEL` | 아니요 | `gpt-audio-1.5` | 면접관 음성 모델 |
| `RESUME_ANALYSIS_MODEL` | 아니요 | `gpt-4.1-mini` | 자기소개서 분석 모델 |
| `RESUME_EDIT_MODEL` | 아니요 | `RESUME_ANALYSIS_MODEL` → `gpt-4.1-mini` | 자기소개서 첨삭 모델 |
| `RESUME_EVALUATION_MODEL` | 아니요 | `INTERVIEW_MODEL` → `gpt-6-luna` | 자기소개서 근거 인용 평가 모델 |
| `JOB_POSTING_MODEL` | 아니요 | `INTERVIEW_MODEL` → `gpt-6-luna` | 채용공고 핵심 역량 추출 모델 |

> `gpt-4.1-mini`는 OpenAI 모델 페이지에 지원 종료 예정으로 표시되어 있습니다. 모델을 바꾸면 결과 형식과 품질을 다시 확인해 주세요.

```bash
npm start
```

`http://localhost:3000`에서 서버가 실행됩니다. 시작 로그에 사용 중인 모델과 허용 출처가 표시되고, 키가 없으면 경고가 나옵니다.

#### 전체 흐름 점검 (선택)

서버를 켠 상태에서 다른 터미널로 실행하면 면접(첫 질문 → 다음 질문 13회 → 종합 피드백)과 자기소개서 분석·첨삭·근거 평가를 실제로 호출해 단계별 성공 여부와 시간을 보여 줍니다. 실제 OpenAI 비용이 발생합니다(추정: 음성 제외 약 0.03달러, 루브릭 평가 포함). 예시 데이터는 모두 가상입니다.

```bash
npm run smoke
```

루브릭 평가 일관성 측정. 순서 정확도·반복 일치율·판단 보류 비율·인용 검증 통과율(자기소개서는 인용 재배치 비율과 평균 토큰도)을 보여 줍니다. 목표값은 이 프로젝트가 정한 사전 기준이며 업계 표준이 아닙니다.

```bash
npm run eval:consistency                     # 면접 답변 21개 × 5회 (추정 약 0.06달러)
npm run eval:consistency -- --target resume  # 자기소개서 18개 × 5회 (추정 약 0.13달러)
```

결과는 `backend/eval/results/`(git 제외)에 저장됩니다. `summary-<target>-latest.json`에는 지표·날짜·모델·기준 답변 수·루브릭 버전만 담기고(답변 원문 없음), `judgments-<target>-*.jsonl`에는 기준 판정이 한 줄씩 담깁니다.

사람 평가와 비교하려면(API 호출 없음): 기록표를 만든 뒤 `eval/humanRatings.<target>.csv`로 저장하고 평가자마다 익명 번호(R1, R2…)와 판정을 적어 실행합니다. 일치율과 가중 카파(이차 가중)를 AI ↔ 평가자, 평가자 ↔ 평가자로 계산합니다.

```bash
npm run eval:agreement -- --target resume --make-template
npm run eval:agreement -- --target resume
```

측정 결과를 화면("평가 신뢰성과 한계")에 게시하려면(API 호출 없음): 측정한 뒤 아래를 실행하고, 생기는 `backend/eval/published/<target>.json`과 `front/src/data/evaluationReliability.json` 두 파일을 커밋합니다. 화면의 값은 이 스크립트로만 바뀌며, 백엔드 테스트가 두 파일이 맞는지 확인합니다(손으로 고친 값은 테스트에서 실패). 게시본에는 답변 원문·원 응답이 들어가지 않습니다. 측정 루브릭 버전이 지금 루브릭과 다르면 게시를 거부합니다.

```bash
npm run eval:publish -- --target resume      # 또는 interview, jobPosting, all
```

채용공고 측정 결과는 `npm run eval:publish -- --target jobPosting`으로 "평가 신뢰성과 한계" 화면의 "채용공고" 탭에 게시합니다. 이 측정에는 사전 목표값이 없어 충족·미달을 표시하지 않고, 모든 비율을 분모와 함께 보여 줍니다. 평가 영향의 직무 연결·그 밖의 기준 분모가 요약에 없으면(이전 측정) 요약의 비율과 전체 건수를 모두 만족하는 유일한 정수 조합을 계산해 쓰고, 화면에 그렇게 계산했다고 밝힙니다.

채용공고 측정(가상 공고 8개 × 5회 + 맞춤 질문 + 공고 있음·없음 평가 비교, 추정 약 0.15달러): 인용 검증 통과율, 역량 유지율, 기준 문장 일치율, 반복 근거 일치율, 광고성 공고 판정률, 지시문 공고에서 걸러낸 비율과 지시를 따른 비율, 맞춤 질문 근거 확인율, 평가 영향(다수 판정이 달라진 비율)을 보여 주고 `summary-jobPosting-latest.json`에 저장합니다. 사전 목표값은 두지 않았습니다.

```bash
npm run eval:posting
```

테스트(실제 API 호출 없음):

```bash
npm test
```

면접관 음성 생성 1회까지 확인하려면(추정 약 0.06달러):

```bash
npm run smoke -- --with-speech
```

### 3. 프론트엔드 실행

```bash
cd front
npm install
npm run serve
```

`http://localhost:8080`에 접속합니다. 백엔드 주소를 바꾸려면 `front/.env.example`을 복사해 `front/.env.local`을 만들고 `VUE_APP_API_BASE_URL`을 지정합니다(기본 `http://localhost:3000`). 프런트엔드 주소가 바뀌면 백엔드의 `CORS_ORIGIN`도 함께 바꿔 주세요.

### 4. (선택) 면접관 음성 테스트

```bash
cd backend
node testInterviewerVoice.cjs
```

## 데모 모드 (API 키 없이 체험)

공모전·포트폴리오 심사처럼 API 키·카메라·마이크 없이 핵심 흐름을 5분 안에 보여 주기 위한 모드입니다. 프런트엔드만으로 동작하며 서버가 필요 없습니다.

- **켜는 방법**
  - 일반 실행 중 홈 화면의 "샘플로 체험하기"를 누르거나 주소 끝에 `?demo=1`을 붙입니다. 배너의 "데모 종료"로 끕니다.
  - 데모 전용 빌드: `VUE_APP_DEMO_MODE=true`로 빌드하면 항상 데모 모드입니다. 이 빌드에는 같은 출처 외의 연결을 막는 CSP가 들어갑니다.
- **동작**
  - 가상의 지원자 A(데이터 분석 신입, 가상 기업)의 샘플로 자소서 분석 → 첨삭(반영·되돌리기) → 면접(13문항, 자동 진행 가능) → 리포트까지 진행합니다.
  - AI를 호출하지 않고, 입력 칸은 샘플로 채워진 읽기 전용입니다. 카메라·마이크·면접관 음성은 쓰지 않으며, 리포트에는 샘플 자세·표정 지표를 보여 줍니다.
  - 모든 화면에 데모 배너가, 결과 화면에 "샘플 결과" 표시가 있습니다. 다운로드 파일명과 첫 줄에도 데모임을 표시합니다.
- **데이터**
  - 샘플은 `front/src/demo/scenarios/`에 있으며, 서버 응답 본문 형식을 그대로 따릅니다. 지금 샘플은 예시로 직접 작성한 것입니다.
  - 데모 중 저장은 탭 단위 저장소(sessionStorage)의 데모 전용 공간에만 하며, 실제 저장 키에는 쓰지 않습니다. 데모 종료나 탭 닫기 때 사라집니다.
- **데모 사이트 배포**: `cd front && npm run build:demo` → `front/dist-demo/`를 정적 사이트로 배포합니다. Cloudflare Pages 설정 방법은 [docs/DEPLOY_DEMO.md](docs/DEPLOY_DEMO.md)를 참고하세요.

## API 요약

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | `/` | 서버 상태와 총 질문 수 |
| POST | `/api/interview/setup` | 면접 설정 검증 (`company`, `position`, `personality`) |
| POST | `/api/interview/question` | 첫 질문(아이스브레이킹) 생성 |
| POST | `/api/interview/followup` | 답변을 반영한 다음 질문 생성, 13번째 답변 뒤에는 마무리 멘트 반환. 선택 `jobContext`가 있으면 직무 전문성·전문성 심화 1·입사 후 목표 질문에 공고 근거 `basis`(확정 역량의 공고 인용 안에서만 인정, 없으면 null) |
| POST | `/api/interview/feedback` | 면접 기록 전체에 대한 종합 피드백 |
| POST | `/api/interview/evaluate` | 답변별 루브릭 평가(근거 인용 검증 포함). `items` 1~13개, 아이스브레이킹은 평가 제외. 선택 `jobContext`(확정한 공고 역량)가 있으면 문항마다 `linkedCompetency`(연결된 역량 id, 판정 기준·루브릭 버전은 그대로) |
| POST | `/api/interview/speech` | 면접관 대사를 WAV 음성으로 반환 (`text`, `voiceGender`, `personality`) |
| POST | `/api/resume/analyze` | 자기소개서 분석 (`company`, `position`, `question`, `answer`, 답변 50자 이상) |
| POST | `/api/resume/edit` | 자기소개서 첨삭 (분석과 같은 입력, 답변 50~5,000자, 선택 `charLimit` 100~5,000) |
| POST | `/api/job-posting/analyze` | 채용공고 핵심 역량 추출 (`company`, `position`, `posting` 100~6,000자). 공고 원문에서 확인된 인용이 있는 역량만 최대 3개. 결과는 사용자가 확인한 뒤에만 면접에 반영 |
| POST | `/api/resume/evaluate` | 자기소개서 근거 인용 평가 (분석과 같은 입력, 답변 50~5,000자, 문항 하나). 분석·첨삭 API와 별도 경로 |

## 참고 사항

- 글꼴·굵기·크기·색·간격·모서리·그림자는 `front/src/styles/global.css`의 CSS 변수(`--font-sans`, `--fw-*`, `--fs-*`, `--color-*`, `--space-*`, `--radius-*`, `--shadow-*`)로만 지정합니다. 컴포넌트에 `font-family`나 색상 값을 직접 쓰지 마세요.
- 헤더·푸터·버튼·카드·안내 문구·빈 상태·확인 창은 `front/src/components/common/`의 공통 컴포넌트(`AppHeader`, `AppFooter`, `AppButton`, `AppCard`, `AppNotice`, `AppEmptyState`, `AppConfirmDialog`)를 사용합니다.

- 모델명, 포트, 허용 출처는 `backend/.env`의 환경변수로 바꿉니다(위 표 참고).
- 백엔드 주소는 `front/.env.local`의 `VUE_APP_API_BASE_URL` 하나로 정해지며, 모든 API 호출이 `services/interviewApi.js`의 `API_BASE_URL`을 사용합니다. 배포할 때는 이 값과 백엔드의 `CORS_ORIGIN`을 함께 바꿔야 합니다.
- 공개 배포 시에는 누구나 API를 호출할 수 있어 비용이 청구될 수 있습니다. 공개 링크에는 실제 AI 호출을 열어 두지 마세요.
- AI가 생성한 질문은 형식 검사(마크다운, 비정상 문자, 물음표로 끝나는지 등)를 통과하지 못하면 최대 3번 다시 생성합니다.
- 피드백은 학습용 참고 자료이며, 실제 기업의 평가나 합격 여부를 뜻하지 않습니다.
