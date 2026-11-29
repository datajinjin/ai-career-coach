# 데모 사이트 배포 (Cloudflare Pages)

공모전·포트폴리오 심사용 **데모 전용 빌드**를 정적 사이트로 배포하는 방법입니다.
데모 빌드에는 API 키도 서버도 없으므로, 공개 링크로 열어 두어도 AI 비용이 생기지 않습니다.

> 화면 이름과 메뉴 위치는 Cloudflare 대시보드 개편에 따라 바뀔 수 있습니다. 2026년 11월 기준으로 작성했습니다.

## 1. 로컬에서 먼저 확인

```bash
cd front
npm install
npm run build:demo
```

- 결과물은 `front/dist-demo/`에 생깁니다. 이 폴더는 git에 올라가지 않습니다.
- `npm run build:demo`가 하는 일
  - `.env.demo`(`NODE_ENV=production`, `VUE_APP_DEMO_MODE=true`)로 빌드합니다.
  - `deploy/cloudflare/_headers`를 결과물에 복사합니다.
- 결과물 확인: 아무 정적 서버로 `dist-demo`를 열어 홈 → "샘플로 체험 시작" → 리포트까지 진행해 봅니다.
  - 예: `npx http-server dist-demo -p 8093`

## 2. Cloudflare Pages에 연결 (Git 연동, 추천)

1. Cloudflare 대시보드에서 **Workers & Pages → Create → Pages → Connect to Git**을 고릅니다.
2. GitHub 저장소 `ai-career-coach`를 선택합니다. Cloudflare GitHub 앱에 저장소 접근 권한이 필요합니다.
3. 빌드 설정

   | 항목 | 값 |
   | --- | --- |
   | Production branch | `main` |
   | Framework preset | None |
   | Build command | `npm run build:demo` |
   | Build output directory | `dist-demo` |
   | Root directory (advanced) | `front` |
   | Environment variables | `NODE_VERSION` = `22` |

4. **Save and Deploy**를 누릅니다. 완료되면 `https://<프로젝트 이름>.pages.dev` 주소가 생깁니다.

- `main`에 머지할 때마다 자동으로 다시 배포됩니다. PR마다 미리보기 주소도 생깁니다.
- **환경변수에 API 키를 넣지 마세요.** 데모 빌드는 키를 쓰지 않습니다.
- 비용: Cloudflare Pages 무료 플랜으로 충분합니다. 사용자 지정 도메인을 쓸 때만 도메인 비용이 듭니다.

### 다른 방법: 직접 업로드
Git 연동 없이 올리려면, 로컬에서 빌드한 뒤 아래 명령으로 올립니다(Cloudflare 로그인 필요).

```bash
npx wrangler pages deploy dist-demo --project-name <프로젝트 이름>
```

## 3. 배포 후 확인할 것

- [ ] 모든 화면 위에 "데모 모드" 배너가 보인다.
- [ ] 홈 → 샘플로 체험 시작 → 분석 → 첨삭 → 면접(자동 진행) → 리포트까지 끝까지 진행된다.
- [ ] 브라우저 개발자 도구 Network 탭에 다른 사이트로 가는 요청이 없다.
- [ ] 응답 헤더에 `content-security-policy`, `x-frame-options: DENY`, `permissions-policy`가 있다.
  - 예: `curl -sI https://<주소>/ | grep -i -E "content-security|x-frame|permissions"`
- [ ] 휴대폰에서 열어도 화면이 깨지지 않는다.

## 4. 데모 빌드가 막는 것

| 장치 | 내용 |
| --- | --- |
| 샘플 응답기 | 화면의 요청을 네트워크 대신 샘플 데이터로 처리합니다(`front/src/demo/`). |
| 요청 차단 | 데모 중 같은 출처가 아닌 `fetch` 요청을 막습니다. |
| CSP (`index.html` 메타 태그 + `_headers`) | 브라우저가 외부 연결·외부 이미지·다른 사이트에 끼워 넣기를 막습니다. |
| Permissions-Policy | 카메라·마이크 권한 자체를 막습니다. 데모는 카메라·마이크를 쓰지 않습니다. |

- 정적 호스팅 업체(Cloudflare)의 접속 기록(IP 등)은 일반적인 웹사이트와 같이 남을 수 있습니다.
