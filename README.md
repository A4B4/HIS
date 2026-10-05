# HIS

온디바이스 100% AI 공감형(F) 가상 남자친구 채팅 앱. 서버 없음, 모든 대화는 기기에만 저장(암호화).

**한눈에 보기: [`docs/OVERVIEW.md`](docs/OVERVIEW.md)** — 기능·구조·지표·결정·남은 일 한 페이지

- 타겟: 20~30대 여성 · 한국어 / English / 日本語
- 스택: Expo SDK 57 · React Native 0.86 · TypeScript
- 성격: F 계열 MBTI 8종 (ENFJ·ENFP·ESFJ·ESFP·INFJ·INFP·ISFJ·ISFP)

## 실행
```bash
npm install
npx expo start --web    # 웹 프리뷰 (목업 응답)
npm test                # 단위 테스트
npm run lint            # ESLint
npx tsc --noEmit        # 타입체크
```
휴대폰 설치: `install_preview.bat` (Windows) → [`docs/ANDROID.md`](docs/ANDROID.md)

## 구조
전체 흐름도: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)

- `App.tsx` 화면 조립 (헤더·대화 목록·입력창·설정 오버레이)
- `src/hooks/useChat.ts` 대화 흐름 (복원, 선톡, 답장 생성 → 후처리 → 타이핑 호흡, 답장 중 새 메시지 처리)
- `src/hooks/useSettings.ts` 설정 로드·저장, 화면 언어·이름
- `src/logic.ts` 말풍선 분할·연타, 한글 줄바꿈, 시간대 판단
- `src/agent/` 3계층 에이전트: 지각(MomentumSensor) → 판단(CognitiveRegulator) → 실행(ExecutionBottleneck)
- `src/persona.ts` 성격 프롬프트, 선톡
- `src/engine.ts` 엔진 인터페이스·목업 / `src/llm.ts` llama.rn 온디바이스 엔진 / `src/model.ts` 모델 파일 관리
- `src/memory/` 장기 기억 · `src/mood.ts` 감정 흐름 · `src/relationship.ts` 기념일 · `src/style.ts`·`src/favorites.ts` 개인화
- `src/guard.ts` 가드레일 · `src/kv.ts`·`src/seal.ts` 암호화 저장 · `src/backup*.ts` 백업 · `src/keepAlive.ts` 백그라운드 유지 · `src/diagnostics.ts` 진단
- `audition/` 모델 오디션(판단 시나리오 40개 × 3언어, 기억 시나리오 8개)

진행 상황·다음 할 일: [`WORKLOG.md`](WORKLOG.md)
