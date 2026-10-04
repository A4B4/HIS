# 전체 흐름

온디바이스 100%. 모든 처리는 휴대폰 안에서 끝나고 서버 통신은 모델 파일 다운로드뿐이다.

## 1. 메시지 한 턴 (3계층 에이전트)

```mermaid
flowchart TD
    U[그녀가 메시지 전송] --> Q{답장 중?}
    Q -- 예 --> W[대기열: 끝난 뒤 묶어서 답장]
    Q -- 아니오 --> R[읽음 표시<br/>pacing: 분위기별 지연]
    U --> SCH[schedule.extractEvent<br/>일정 인지] --> PRO[proactive<br/>안부 저장 + 로컬 알림 예약]

    R --> L1
    subgraph L1[1단계 지각 · agent/MomentumSensor]
      S1[guard.detectCrisis 위기]
      S2[pacing.classifyMood 분위기<br/>+ intensity 0~1 감정 강도]
      S3[의도 규칙 ko/en/ja<br/>거리두기·자책·투정·괜찮아·단답<br/>질투·외모·기념일·좋은소식·남친의 하루]
    end
    L1 --> L2
    subgraph L2[2단계 판단 · agent/CognitiveRegulator]
      D1{위기?} -- 예 --> D2[태세: 위기<br/>자기 얘기 금지]
      D1 -- 아니오 --> D0[태세 1개 선택<br/>거리두기 · 위로 · 축하 · 일상<br/>prompts.json stances]
      D0 --> D3[상황 지침 최대 3개<br/>prompts.json directives]
      D3 --> D4{자기 얘기 허용?<br/>그녀가 물었거나 가벼운 톡}
      D4 -- 예 --> D5[+ 가상 일과 circadian]
    end
    L2 --> L3
    subgraph L3[3단계 실행 · agent/ExecutionBottleneck]
      M1[recall 기억 · 현재: 최근 대화<br/>확장 예정: 장기 기억·감정 이력]
      M2[messages.buildMessages<br/>system 고정 핵심 + few-shot + 최근 12개<br/>+ 마지막 턴에 판단 블록: 태세 + 지침 + 일과]
      M3[engine.reply<br/>llama.rn Gemma-4-E4B / 웹은 목업]
      M4[guard.finalizeReply<br/>감탄사 첫마디 제거 · 이모지 1개 · 위기 시 상담 번호]
      M1 --> M2 --> M3 --> M4
    end
    L3 --> B[말풍선 분할 logic.splitIntoBubbles]
    B --> P[pacing.planPacing<br/>고민 시간 - 생성 시간, 말풍선별 타이핑·간격]
    P --> UI[대화창에 연타 도착]
```

## 2. 선톡 (먼저 말 걸기)

```mermaid
flowchart LR
    A[앱 시작] --> B{밀린 일정 안부?}
    B -- 예 --> C[안부 톡<br/>LLM: 상황 안내 note / 모델 없으면 템플릿]
    B -- 아니오 --> D{3시간 이상 대화 없음?}
    D -- 예 --> E[시간대 선톡 firstTalk]
    N[로컬 알림 탭 / 앱 복귀] --> B
    T[앱 켜둔 채 안부 시각 도달 · 타이머] --> B
```

## 3. 설계 원칙

| 원칙 | 이유 |
|---|---|
| system 프롬프트는 고정 핵심만 (ko 약 730자, v4.2의 37%) | 소형 모델 혼동·규칙 누출 감소, llama.rn 프롬프트 캐시 재사용 → 첫 답장 지연 감소 |
| 상황별 지침은 마지막 user 턴에 주입 | 캐시를 깨지 않고 이번 답장에만 적용 |
| 안전·형식 규칙은 코드로 강제 (guard) | 모델이 프롬프트를 100% 따르지 못함 (오디션에서 확인) |
| 지각은 규칙 기반 (LLM 호출 없음) | 즉시·결정적·테스트 가능. 추가 추론 비용 0 |
| 프롬프트·지침 원본은 `src/prompts.json` 하나 | 앱과 오디션(`audition/run.py` → `scripts/build-messages.ts`)이 같은 파이프라인 사용 |

## 4. 파일 지도

| 계층 | 파일 |
|---|---|
| 화면 | `App.tsx`, `src/components/*`, `src/hooks/useChat.ts`, `src/hooks/useSettings.ts` |
| 에이전트 | `src/agent/MomentumSensor.ts`, `CognitiveRegulator.ts`, `ExecutionBottleneck.ts` |
| 프롬프트 | `src/prompts.json`(base·stances·directives·types·fewshot·circadian), `src/persona.ts`, `src/messages.ts`, `src/circadian.ts` |
| 추론 | `src/llm.ts`(llama.rn), `src/engine.ts`(인터페이스·목업), `src/model.ts`(모델 파일) |
| 안전·리듬 | `src/guard.ts`, `src/pacing.ts`, `src/logic.ts` |
| 관계성 | `src/schedule.ts`, `src/proactive.ts` |
| 가져오기 | `src/chatimport.ts` (대화 파일 파서, UI 연결 예정) |
| 저장 | `src/storage.ts` (암호화 예정) |
