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
- **임시 저장**: 진행 중인 면접과 피드백을 `localStorage`에 저장해 새로고침해도 이어서 진행할 수 있습니다.
- **첨삭본 되돌리기**: 첨삭 결과를 초안에 반영하면 반영 직전의 원래 답변을 `ai_career_coach_resume_revision_backup_v1`(localStorage)에 문항별로 하나씩 보관하고, 결과 화면의 "되돌리기"로 복구할 수 있습니다. 보관본은 되돌리기 성공, 그 문항으로 새 분석·첨삭 시작, 초안 전체 삭제 때 정리됩니다.

## 기술 스택

| 구분 | 사용 기술 |
| --- | --- |
| 프론트엔드 | Vue 3, Vue CLI 5, Vuex, Vue Router, Less, `@mediapipe/tasks-vision` |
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
│   │   ├── index.js, users.js       # express-generator 기본 라우트 (미사용)
│   ├── testInterviewerVoice.cjs     # 면접관 음성 생성 테스트 스크립트 (WAV 파일 저장)
│   ├── app.js, bin/www, views/, public/   # express-generator 기본 골격 (npm start에서는 미사용)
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
    │   │   ├── HelloWorld.vue               # Vue CLI 기본 컴포넌트 (미사용)
    │   │   └── common/                      # 공통 UI: AppHeader, AppFooter, AppButton, AppCard, AppNotice, AppEmptyState
    │   ├── services/
    │   │   ├── interviewApi.js      # 백엔드 호출 공통 함수 (API_BASE_URL)
    │   │   └── interviewDraft.js    # localStorage 임시 저장/복원
    │   ├── data/interviewers.js     # 면접관 6명 정보
    │   ├── assets/interviewers/     # 면접관 이미지
    │   ├── assets/fonts/pretendard/ # Pretendard 웹폰트 (SIL OFL 1.1)
    │   ├── styles/global.css        # 디자인 토큰(글꼴·색·간격·모서리·그림자)과 기본 스타일
    │   ├── router/, store/, views/  # Vue CLI 기본 구성 (화면 전환은 App.vue에서 처리)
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

`backend/.env` 파일을 만들고 API 키를 넣습니다. 이 파일은 `.gitignore`에 포함되어 있으니 커밋하지 마세요.

```
OPENAI_API_KEY=sk-...
# 선택: 자기소개서 분석 모델 (기본값 gpt-4.1-mini)
RESUME_ANALYSIS_MODEL=
# 선택: 자기소개서 첨삭 모델 (없으면 RESUME_ANALYSIS_MODEL, 그다음 gpt-4.1-mini)
RESUME_EDIT_MODEL=
```

```bash
npm start
```

`http://localhost:3000`에서 서버가 실행됩니다.

### 3. 프론트엔드 실행

```bash
cd front
npm install
npm run serve
```

`http://localhost:8080`에 접속합니다. 백엔드의 CORS는 이 주소만 허용합니다.

### 4. (선택) 면접관 음성 테스트

```bash
cd backend
node testInterviewerVoice.cjs
```

## API 요약

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | `/` | 서버 상태와 총 질문 수 |
| POST | `/api/interview/setup` | 면접 설정 검증 (`company`, `position`, `personality`) |
| POST | `/api/interview/question` | 첫 질문(아이스브레이킹) 생성 |
| POST | `/api/interview/followup` | 답변을 반영한 다음 질문 생성, 13번째 답변 뒤에는 마무리 멘트 반환 |
| POST | `/api/interview/feedback` | 면접 기록 전체에 대한 종합 피드백 |
| POST | `/api/interview/speech` | 면접관 대사를 WAV 음성으로 반환 (`text`, `voiceGender`, `personality`) |
| POST | `/api/resume/analyze` | 자기소개서 분석 (`company`, `position`, `question`, `answer`, 답변 50자 이상) |
| POST | `/api/resume/edit` | 자기소개서 첨삭 (분석과 같은 입력, 답변 50~5,000자, 선택 `charLimit` 100~5,000) |

## 참고 사항

- 글꼴·굵기·크기·색·간격·모서리·그림자는 `front/src/styles/global.css`의 CSS 변수(`--font-sans`, `--fw-*`, `--fs-*`, `--color-*`, `--space-*`, `--radius-*`, `--shadow-*`)로만 지정합니다. 컴포넌트에 `font-family`나 색상 값을 직접 쓰지 마세요.
- 헤더·푸터·버튼·카드·안내 문구·빈 상태는 `front/src/components/common/`의 공통 컴포넌트(`AppHeader`, `AppFooter`, `AppButton`, `AppCard`, `AppNotice`, `AppEmptyState`)를 사용합니다.

- 사용하는 모델명은 `backend/server.cjs` 상단의 `MODEL`, `AUDIO_MODEL` 상수에서 바꿀 수 있습니다.
- 백엔드 주소는 `front/src/services/interviewApi.js`의 `API_BASE_URL`에, 허용 출처는 `server.cjs`의 `cors` 설정에 고정되어 있습니다. 배포할 때는 두 곳을 함께 바꿔야 합니다.
- AI가 생성한 질문은 형식 검사(마크다운, 비정상 문자, 물음표로 끝나는지 등)를 통과하지 못하면 최대 3번 다시 생성합니다.
- 피드백은 학습용 참고 자료이며, 실제 기업의 평가나 합격 여부를 뜻하지 않습니다.
