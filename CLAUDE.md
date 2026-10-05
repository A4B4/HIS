# HIS — Claude Code 작업 규칙

@AGENTS.md

## 세션 시작 시 (필수)
1. **`WORKLOG.md`** 읽기 → 최근 로그·`## TODO`부터 이어서 작업 (작업 원본 = 이 PC 폴더 `C:\Project\HIS2`. 클라우드 작업분을 받을 때만 `git pull`)
2. 한 페이지 요약: `docs/OVERVIEW.md` · 흐름: `docs/ARCHITECTURE.md` · 측정: `audition/RESULTS.md`
3. 구조 파악/영향 범위: **GRAFT**(`graft ask/callers/grep/skeleton`) 우선 — 사용자 요청. 보조: `npm run graph`

## 사용자 규칙
- 답변: **한국어, 간결체**(인사·군더더기 없이 사실·결론·불릿)
- **모든 작업은 `WORKLOG.md`에 즉시 기록** (다른 세션이 바로 이어받을 수준). 큰 변경이면 `docs/OVERVIEW.md`도 갱신
- 모델 **Gemma-4-E4B 고정** — 문제는 모델 교체가 아니라 운영 최적화로 해결 (사용자 결정)
- 온디바이스 원칙: 서버·계정·API 없음, 네트워크는 모델 다운로드 1회
- 남친 가상 일정 없음(언제든 즉시 공감) · 논란 주제는 "우리 둘에 집중"으로 전환

## 작업 흐름
- 브랜치 → 커밋 → push → PR → 머지 (저장소 `A4B4/HIS`, 기본 브랜치 `main`)
- 끝내기 전: `npm test` · `npm run lint` · `npx tsc --noEmit` 통과
- 패키지 추가: `npx expo install <pkg>` (npm add 금지)
- 폰 테스트: `install_preview.bat` (이 폴더 코드 그대로 빌드·설치, git pull 안 함 — 커밋 안 한 변경도 들어감) → 앱 설정 > AI 모델 > **진단 파일 내보내기** JSON으로 분석
- PC 오디션: `python audition\run.py ...`, `python audition\memory.py ...` (모델: `audition\models\`)

## 로컬(Windows) 주의
- PowerShell `*>` 리다이렉트는 한글을 cp949로 깨뜨림 → 콘솔 출력 그대로 보거나 jsonl 사용
- `git pull` 뒤에는 `npm install`
- `android/`·`ios/`는 prebuild 생성물 — 직접 수정 금지, `app.json`·`plugins/`로 설정
