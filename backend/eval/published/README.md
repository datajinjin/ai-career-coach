# 화면에 게시한 측정 요약

`npm run eval:publish`가 쓰는 폴더입니다. 손으로 고치지 마세요.

- `<target>.json` (`resume`, `interview`, `jobPosting`): `eval/results/summary-<target>-latest.json`에서 화면에 필요한 필드만 옮긴 게시본입니다. 답변 원문·원 응답·판정 기록은 들어가지 않습니다.
- 이 게시본으로 `front/src/data/evaluationReliability.json`이 만들어지고, 백엔드 테스트가 둘이 맞는지 확인합니다.
- 다시 측정했다면: `npm run eval:consistency [-- --target resume]` → `npm run eval:publish -- --target <target>` → 두 파일을 커밋합니다.
- 채용공고(`jobPosting.json`)는 `npm run eval:posting` → `npm run eval:publish -- --target jobPosting`으로 만듭니다. 사전 목표값이 없고(`targets: null`), 평가 영향의 직무 연결·그 밖의 기준 분모를 요약의 비율과 전체 건수로 계산했다면 `impactSplit.derived: true`로 표시됩니다.
