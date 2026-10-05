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
    subgraph L1[1단계 지각]
      S0[agent/NeedJudge · LLM 판단<br/>규칙이 기본값일 때만 호출<br/>욕구 8가지 중 1개 · JSON 스키마 · 실패 시 규칙]
      S1[guard.detectCrisis 위기 · 규칙이 항상 우선]
      S2[pacing.classifyMood 분위기 + intensity]
      S3[agent/MomentumSensor 의도 규칙<br/>분명한 거리두기 우선 · 상황 지침 보조 · 예비 욕구 추정]
    end
    L1 --> L2
    subgraph L2[2단계 판단 · agent/CognitiveRegulator]
      D1{위기·거리두기?} -- 예 --> D2[욕구 지침만<br/>자기 얘기 금지]
      D1 -- 아니오 --> D0[욕구 지침 1개<br/>위로·안심·관심·축하·놀이·일상<br/>prompts.json stances]
      D0 --> D3[규칙이 잡은 상황 지침 보조 최대 3개<br/>prompts.json directives]
      D3 --> D4[자기 얘기 허용?<br/>그녀가 물었거나 가벼운 톡 · 남친 일정 없음 = 언제든 즉답]
    end
    L2 --> L3
    subgraph L3[3단계 실행 · agent/ExecutionBottleneck]
      M1[memory/logic.recallMemories<br/>장기 기억 중 관련 3개 · 주제어·글자 겹침 · 위기 땐 제외]
      M2[messages.buildMessages<br/>system 고정 핵심 + few-shot + 최근 12개<br/>+ 마지막 턴에 판단 블록: 태세 + 지침 + 기억]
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
| 감정이 아니라 욕구 8가지로 판단 | 감정은 무한하지만 욕구는 유한 → 새 감정마다 규칙을 늘리지 않음 |
| 규칙 + AI 분업 (하이브리드) | 규칙은 구체적 단서에 빠르고 정확, AI는 규칙 밖 감정 담당. 측정: AI 53 · 규칙 54 · 하이브리드 63 / 72, AI 호출 33% |
| 안전은 규칙이 우선 | 위기 키워드·분명한 거리두기는 LLM 판단과 무관하게 적용. LLM 실패 시 규칙 욕구로 대체 |
| 판단 호출도 같은 대화 앞부분 사용 | 판단과 답장이 프롬프트 캐시를 공유 → 추가 지연 최소화 |
| 프롬프트·지침 원본은 `src/prompts.json` 하나 | 앱과 오디션(`audition/run.py` → `scripts/build-messages.ts`)이 같은 파이프라인 사용 |

## 4. 파일 지도

| 계층 | 파일 |
|---|---|
| 화면 | `App.tsx`, `src/components/*`, `src/hooks/useChat.ts`, `src/hooks/useSettings.ts` |
| 에이전트 | `src/agent/NeedJudge.ts`(LLM 욕구 판단), `MomentumSensor.ts`(규칙 지각), `CognitiveRegulator.ts`, `ExecutionBottleneck.ts` |
| 기억 | `src/memory/logic.ts`(합치기·꺼내기·열린 고리), `reflect.ts`(추출 프롬프트·파싱), `store.ts`(저장·실행), `background.ts`(유휴 작업) |
| 프롬프트 | `src/prompts.json`(base·stances·directives·types·fewshot), `src/persona.ts`, `src/messages.ts` |
| 추론 | `src/llm.ts`(llama.rn), `src/engine.ts`(인터페이스·목업), `src/model.ts`(모델 파일) |
| 안전·리듬 | `src/guard.ts`, `src/pacing.ts`, `src/logic.ts` |
| 관계성 | `src/schedule.ts`, `src/proactive.ts` |
| 가져오기 | `src/chatimport.ts` (대화 파일 파서, UI 연결 예정) |
| 저장 | `src/storage.ts` (암호화 예정) |

## 기억 (P1, 전부 기기 안)
```mermaid
flowchart LR
  C[대화 저장] --> T{대화 멈춤 90초<br/>앱 떠남<br/>백그라운드 작업 6시간+}
  T --> R[memory/store.reflectPending<br/>밀린 대화 → LLM JSON 추출<br/>답장과 같은 프롬프트 앞부분 · 답장 오면 중단]
  R --> S[(fbf.memory.v1<br/>person·like·dislike·fact·thread·relationship)]
  S --> Q[답장 때 recallMemories → 판단 블록]
  S --> O[threadToAsk → 3시간+ 만에 앱 열면<br/>열린 고리 안부 선톡]
```
- 학습(가중치 변경) 아님 → 기억 정리. 폰 유휴 시간: `memory/background.ts` (expo-background-task, WorkManager, 최소 6시간, OS가 시각 결정)
- 예열: 모델 준비 시 `engine.warm` → 고정 프롬프트 계산 + KV 세션 파일(`models/prompt.session`) 저장 → 다음 실행 때 재사용
- 생성 순서: `llm.ts run()` 컨텍스트 1개 직렬화, 답장이 오면 백그라운드 생성 `stopCompletion`
- 대화 삭제 = 기억 삭제

## 개인화 (P2, 비용 0)
- ♡: 남친 답장 길게 누르기 → `favorites.ts` [그녀 말, 남친 답] 저장 → `persona.shotsFor()`가 공통 few-shot 뒤에 최근 2개 추가 (모든 호출이 같은 앞부분 → 캐시 유지)
- 말투: `style.ts` 그녀 최근 40개 통계 → 판단 블록 뒤 한 줄 (짧게/길게, ㅋㅋ, ㅠㅠ, 이모지 유무)
- 판단 블록 순서: 태세 → 상황 지침 → 기억 → 말투 (위기: 태세만)

## 감정 흐름 · 기념일 (P3, 규칙)
- `mood.ts`: 턴마다 욕구·위기 → 하루 기록(60일). 패턴: 최근 3일 위기 > 3일 연속 힘듦 > (그 뒤) 밝아짐 > 같은 요일 4주 중 3번 힘듦 → 판단 블록 한 줄
- 먼저 말 걸기 우선순위: 일정 안부 > 기념일 > 열린 고리 > 힘든 흐름 안부 > 시간대 선톡
- `relationship.ts`: 첫 대화 = 1일째, 100·200·300·500·1000일, 매년 같은 날 N주년
- 판단 블록 순서: 태세 → 상황 지침 → 기억 → 흐름 → 말투

## 자율 사이클 (인지 → 추론·갱신 → 행동) — v7.8
```mermaid
flowchart LR
  P[인지<br/>규칙 지각 · 위기 우선<br/>기억 꺼내기(단어+의미) · 감정 흐름] --> R[추론<br/>판단 필요할 때만 LLM<br/>※ 실측 판단>10초 기기면 규칙만<br/>태세·지침 → ContextBudget 예산 배분]
  R --> A[행동<br/>생성 → 가드레일<br/>근거 없는 힘든 상태 추측 문장 제거 · 4문장 단문 · 위기 안내]
  A --> U[갱신<br/>속도 학습(EMA, fbf.perf.v1)<br/>감정 기록 · 유휴 기억 정리]
  U --> P
```
- `agent/ContextBudget.ts`: 새로 계산될 토큰 = 직전 대화 + 판단 블록(앞부분은 KV 캐시). 예산 = 실측 프롬프트 속도 × 5초 − 직전 대화 − 필수 지침, 최저 60토큰. 우선순위: 최근 위기 흐름 0.5 > 기억(점수 순) 1~ > 그 외 흐름 2 > 말투 3
- `guard.dropUngrounded`: rough day·스트레스·疲れ 등 단정 문장은 그녀의 최근 말·기억에 근거 없으면 삭제. `capSentences`: 4문장 초과 → 앞 3 + 마지막
- 설정 > AI 모델 `ctx used/budget -뺀 수`

## 구조 지도 (2026-10-05, `npm run graph`)
코드 3,904줄(테스트 820줄 별도), 모듈 50개, **순환 의존 0**. 순수 모듈 30개(테스트 가능) · 네이티브 20개(화면·저장·추론).

```mermaid
flowchart TB
  subgraph UI[화면 · 네이티브]
    App --> useChat & useSettings
    App --> Settings[SettingsScreen · ModelSection · BackupSection]
    App --> Bubbles[Bubble · Typing · InputBar · ChatHeader]
  end
  subgraph ORCH[조율 · 네이티브]
    useChat[hooks/useChat<br/>318줄 · 의존 19]
  end
  subgraph CORE[판단 코어 · 순수]
    EB[agent/ExecutionBottleneck] --> MS[MomentumSensor] & NJ[NeedJudge] & CR[CognitiveRegulator] & CB[ContextBudget] & TT[TopicTracker]
    MS --> SEN[Sensitive] & guardP[guard] & pacing & schedule
    CR --> TT
    ML[memory/logic · reflect · vectors] 
    mood & relationship & style & favorites & messages & persona
  end
  subgraph IO[저장 · 추론 · 알림 · 네이티브]
    llm[llm · llama.rn] --> model
    kv[kv · AES-GCM] --> seal & b64
    storage --> kv
    mstore[memory/store] --> kv
    proactive[proactive · 알림]
    bg[memory/background · WorkManager]
    diag[diagnostics · trace · backupIO]
  end
  useChat --> EB & ML & mood & relationship & style & favorites
  useChat --> llm & storage & mstore & proactive & diag
  EB --> llm
  bg --> mstore & llm
```

| 지표 | 값 | 의미 |
|---|---|---|
| 가장 많이 쓰이는 모듈 | i18n 26 · logic 15 · persona 13 · theme 9 · kv 7 | 바꾸면 영향 큼 → 순수·안정 유지 |
| 가장 많이 의존하는 모듈 | useChat 19 · App 16 · ExecutionBottleneck 10 | 조율 지점 |
| 미사용 | chatimport(206줄) | 카톡·LINE 가져오기 — 화면 미연결 |

**리팩토링 후보**
1. `hooks/useChat` (318줄, effect·callback 16개): 복원·선톡(일정/기념일/고리/흐름)·답장·돌아보기·알림·♡·진단이 한 훅에 → `useProactive` / `useReflect` / `useTurn`으로 분리
2. `llm.ts` (219줄): 엔진·생성 큐·속도 학습·임베딩·예열 → `llm/queue`, `llm/embed`, `llm/perf`
3. `storage.ts`: 대화·♡·감정·관계·설정 저장이 한 파일 → 각 도메인 옆으로 (memory/store처럼)
