# WORKLOG — F남친 온디바이스 채팅 앱

> 다음 세션: 이 파일만 읽고 바로 이어서 작업. 규칙: 간결체(caveman ultra), 작업마다 이 파일 갱신.

## 제품
- 온디바이스 100% AI 공감형(F) 가상 남친 채팅. 타겟 20~30대 여성. 한·영·일.
- Expo SDK 57 / RN 0.86 / TS. 서버 0, API 비용 $0. 최소 8GB RAM.
- 성격: F 기본 + ESFP / ENFJ 선택.

## 구조
- `App.tsx` 채팅 화면(헤더, 성격 칩, 언어 토글, 리스트, 입력)
- `src/logic.ts` 말풍선 분할 `splitIntoBubbles`, 연타 지연 `burstDelay`, 그룹/시간/날짜 판단, `keepAll`(한글 줄바꿈), `timeSlot`
- `src/persona.ts` 시스템 프롬프트(lang×type), 선톡 템플릿
- `src/engine.ts` 응답 엔진 인터페이스 + 목업(키워드)
- `src/i18n.ts` 화면 문구 ko/en/ja, 시간·날짜 포맷
- `src/storage.ts` AsyncStorage (암호화 TODO)
- `src/components/` Bubble, Typing, DateDivider · `src/icons.tsx` SVG
- `audition/` 모델 오디션(시나리오·실행·블라인드 채점)

## 실행
- 패키지 설치: `EXPO_OFFLINE=1 npx expo install <pkg>` (api.expo.dev 프록시 차단)
- 타입체크 `npx tsc --noEmit` · 웹 `EXPO_OFFLINE=1 npx expo export -p web`

## 로그
- 2026-10-04: 이전 세션 산출물 유실(미push) → 요약 기반 재작성. 웹 프리뷰 OK. 한글 줄바꿈 해결(web keep-all / iOS hangul-word / Android U+2060). 화면 문구 다국어 해결.
- GitHub 토큰 무효 → push 불가. 사용자 재연결 필요.
- 오디션 파이프라인 재작성(`audition/`), 가짜 데이터로 make/score 검증 OK. huggingface.co 네트워크 정책 차단 → 모델 다운로드 불가. 사용자 로컬 실행 또는 허용 도메인 추가 필요.

## TODO
1. 오디션: Qwen3.5-4B 실행 → (선택) Gemma-4-E4B → 블라인드 채점 → 모델 확정
2. llama.rn 연동(dev build), 모델 다운로드 화면
3. 암호화 저장(SQLCipher + secure-store), RAG 메모리, LoRA 개인화, 위젯
4. 앱 이름/브랜드 확정
