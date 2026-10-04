# HIS

온디바이스 100% AI 공감형(F) 가상 남자친구 채팅 앱. 서버 없음, 모든 대화는 기기에만 저장.

- 타겟: 20~30대 여성 · 한국어 / English / 日本語
- 스택: Expo SDK 57 · React Native 0.86 · TypeScript
- 성격: F 계열 MBTI 8종 (ENFJ·ENFP·ESFJ·ESFP·INFJ·INFP·ISFJ·ISFP)

## 실행
```bash
npm install
npx expo start          # Expo Go / 웹
npx tsc --noEmit        # 타입체크
```

## 구조
- `App.tsx` 대화창 + 설정 오버레이
- `src/logic.ts` 말풍선 분할·연타, 한글 줄바꿈, 시간대 판단
- `src/persona.ts` 성격 프롬프트, 선톡
- `src/engine.ts` 응답 엔진(현재 목업 → 온디바이스 LLM 예정)
- `audition/` 모델 오디션(시나리오 45개, 블라인드 채점)

진행 상황·다음 할 일: [`WORKLOG.md`](WORKLOG.md)
