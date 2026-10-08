# WORKLOG — F남친 온디바이스 채팅 앱

> 다음 세션: 이 파일만 읽고 바로 이어서 작업. 규칙: 간결체(caveman ultra), 작업마다 이 파일 갱신.
> 한 페이지 요약: [`docs/OVERVIEW.md`](docs/OVERVIEW.md) (기능·구조·지표·결정·남은 일) — 큰 변경 때 함께 갱신

## 제품
- 온디바이스 100% AI 공감형(F) 가상 남친 채팅. 타겟 20~30대 여성. 한·영·일.
- Expo SDK 57 / RN 0.86 / TS. 서버 0, API 비용 $0. 최소 8GB RAM.
- 기기 전제(사용자 확인): 요즘 폰 RAM 8GB 초과, 저장공간 256GB 이상이 일반적 → 4~5GB 모델 크기는 제약 아님.
- 성격: F 기본 + F계열 MBTI 8종(ENFJ·ENFP·ESFJ·ESFP·INFJ·INFP·ISFJ·ISFP), 설정에서 선택. 기본 ENFJ.
- 대화창 원칙: 유저와 AI 둘만의 공간. 헤더=아바타+이름+설정(톱니)만. 말풍선 위 이름 없음. 메타 UI(성격·언어·안내)는 설정 화면으로.

## 구조
- `App.tsx` 화면 조립만 (상태 전환, 라우터 미사용)
- `src/hooks/useChat.ts` 대화 흐름 · `src/hooks/useSettings.ts` 설정
- `src/components/` Bubble, Typing, DateDivider, ChatHeader, InputBar, SettingsScreen, ModelSection
- `src/components/SettingsScreen.tsx` 이름·성격 8종·언어(Auto/ko/en/ja)·개인정보 안내·대화 삭제
- `src/logic.ts` 말풍선 분할 `splitIntoBubbles`, 연타 지연 `burstDelay`, 그룹/시간/날짜 판단, `keepAll`(한글 줄바꿈), `timeSlot`
- `src/prompts.json` 시스템 프롬프트 원본(v2, base×lang + 성격 8종). 앱(`persona.ts`)과 오디션(`run.py`)이 공유
- `src/persona.ts` 프롬프트 조립, 선톡 템플릿
- `src/engine.ts` 응답 엔진 인터페이스 + 목업(키워드)
- `src/i18n.ts` 화면 문구 ko/en/ja, 시간·날짜 포맷
- `src/chatimport.ts` 대화 내보내기(.txt) 로컬 파서: 카카오톡 Android/iOS/PC·LINE 감지, 정화(방향 조작·제로폭·제어문자), 개인정보 마스킹(전화·이메일·링크·주민·카드·계좌·실명→별칭), 최근 60개 제한, 프롬프트 주입 방지 인용 블록
- `src/pacing.ts` 타이핑 호흡: 분위기 분류(crisis/heavy/excited/light/neutral) → 읽음·고민·타이핑·간격 계산, LLM 생성 시간은 고민 시간에서 차감
- `src/guard.ts` 출력 후처리(이모지 1개, 위기 안내)
- `src/__tests__/` node:test (`npm test`)
- `src/llm.ts` llama.rn 엔진(n_ctx 4096, CPU, enable_thinking false, 성능 stats) · `src/messages.ts` LLM 메시지 구성(system→few-shot→최근 12개) · `src/model.ts` 모델 파일(다운로드 이어받기, 기기 파일 가져오기, 삭제) · `src/components/ModelSection.tsx` 설정 내 모델 관리·성능 표시
- Android: `app.json` package com.a4b4.his, plugins llama.rn·build-properties(minSdk 26, arm64-v8a 전용, R8 minify+shrink)·notifications, `eas.json` preview=APK. 가이드 `docs/ANDROID.md`
- `src/schedule.ts` 일정 인지(규칙 기반 ko/en/ja: 면접·발표·시험·회의·병원 + 날짜/시각 → 시작·종료·안부 시각, 지난 일 무시, 23~8시 회피) · `src/proactive.ts` 안부 저장·로컬 알림 예약(expo-notifications, 잠금화면엔 "새 메시지"만)·안부 문구(LLM 상황 안내 note / 모델 없을 때 템플릿)
- `src/agent/` 3계층: MomentumSensor(위기·분위기·의도·일정 지각, 규칙 기반) → CognitiveRegulator(태세 결정 + 지침 최대 3개 + 자기 얘기 허용 여부) → ExecutionBottleneck(기억 자리 + 메시지 조립 + 추론 + guard). 흐름도 `docs/ARCHITECTURE.md`
- `scripts/build-messages.ts` 오디션이 앱과 같은 파이프라인으로 메시지 생성
- `src/agent/NeedJudge.ts` LLM 욕구 판단(감정 자유 서술 + 욕구 8가지: crisis·space·comfort·reassurance·attention·celebrate·playful·connect, JSON 스키마, 실패 시 규칙). 규칙 지각은 안전장치·보조·예비
- `src/storage.ts` 대화·설정·♡·감정·관계 → `src/kv.ts`(문서 폴더 파일, **AES-256-GCM 암호화**, 키 = expo-secure-store/Android Keystore; 웹 localStorage 평문) · `src/seal.ts` 암복호(@noble/ciphers)
- `src/memory/` 장기 기억(P1): logic.ts 순수(합치기·꺼내기·열린 고리·메모 블록), reflect.ts 추출 프롬프트·파싱(답장과 prefix 공유), store.ts kv 저장 + reflectPending, background.ts expo-background-task 유휴 정리(6h+)
- `src/style.ts` 말투 맞추기(그녀 최근 40개 통계: 길이·ㅋㅋ·ㅠㅠ·이모지 → 특징 한 줄) · `src/favorites.ts` ♡ 답장 → 개인 예시 [그녀 묶음, 남친 묶음], `persona.shotsFor()` = 공통 few-shot + 개인 최근 2개
- `src/mood.ts` 감정 흐름(하루 단위 total/heavy/crisis, 60일) → 패턴(최근 위기·3일 연속 힘듦·밝아짐·요일) 한 줄 + 먼저 안부 판단 · `src/relationship.ts` 기념일(한국식 1일째, 100/200/300/500/1000일 + N주년)
- `src/backup.ts` 암호화 백업 파일(.his: scrypt N=2^14 비밀번호 키 → AES-256-GCM, 알려진 키만 복원) · `src/backupIO.ts` 공유 시트(expo-sharing)로 Drive 등에 저장 / DocumentPicker로 복원 · `src/components/BackupSection.tsx`
- `src/memory/vectors.ts` P4 의미 검색(선택): int8 임베딩, 코사인 0.8→0.9 구간 0~3점 가산. 임베딩 모델 `models/embed.gguf`(설정에서 가져오기, 권장 multilingual-e5-small GGUF), llm.ts 별도 embedding 컨텍스트(n_ctx 512), 벡터 `fbf.memvec.v1`
- `src/agent/ContextBudget.ts` 자기 제어형 맥락 예산(실측 속도 EMA → 기억·흐름·말투 선택, 느린 기기 LLM 판단 생략) · guard `dropUngrounded`/`capSentences` 인지 가드레일
- `src/trace.ts` 턴별 진단(판단·프롬프트·생성·ctx·turnMs·firstBubbleMs, 최근 100턴, 암호화 kv) · `src/diagnostics.ts` 설정 > AI 모델 > '진단 파일 내보내기' → JSON(기기·perf·stats·trace·기억 목록·최근 대화 150) 공유
- `src/agent/TopicTracker.ts` 화제 흐름(invite "궁금해?" / waning 짧은 맞장구 2연속) → regulate가 dig(파고들기, 기본) 또는 waning 지침 추가
- `src/agent/Sensitive.ts` 논란 주제 감지(정치·종교 의견 유도, 집단 비하, 불법, 성적, 의료·법률·투자 판단 요청; 그녀가 겪은 피해는 제외) → redirect(직전 화제 anchor로 복귀)/advice(전문가 권유) 지침
- `src/keepAlive.ts` 답장 생성 중 짧은 포그라운드 서비스(react-native-background-actions, Android 14+ shortService, 170초 안전 정지, 앱 화면일 때만 시작) · `plugins/withShortService.js` 서비스 타입 선언
- `src/icons.tsx` SVG (UI용 라이브러리는 용량 작아 유지)
- `audition/` 모델 오디션(시나리오·실행·블라인드 채점)

## 실행
- 패키지 설치: `EXPO_OFFLINE=1 npx expo install <pkg>` (api.expo.dev 프록시 차단)
- 타입체크 `npx tsc --noEmit`(noUnusedLocals) · 테스트 `npm test` · 린트 `EXPO_OFFLINE=1 npm run lint` · 웹 `EXPO_OFFLINE=1 npx expo export -p web`
- 휴대폰 설치(Windows): `install_preview.bat` (로컬 prebuild+gradlew release APK → adb 설치 → 모델 복사, Android Studio 필요). `install`=재설치만, `eas`=클라우드 빌드

## 로그
- 2026-10-04: 이전 세션 산출물 유실(미push) → 요약 기반 재작성. 웹 프리뷰 OK. 한글 줄바꿈 해결(web keep-all / iOS hangul-word / Android U+2060). 화면 문구 다국어 해결.
- 저장소: github.com/A4B4/HIS (private), 기본 브랜치 main.
- 오디션 파이프라인 재작성(`audition/`), 가짜 데이터로 make/score 검증 OK. huggingface.co 네트워크 정책 차단 → 모델 다운로드 불가. 사용자 로컬 실행 또는 허용 도메인 추가 필요.

- 2026-10-04: 성격 8종 설정 화면 추가, 대화창 정리(헤더 최소화, 칩·언어토글·안내문 제거). 웹 프리뷰 확인. 오디션 run.py는 아직 ESFP/ENFJ만 → 필요 시 8종 확장.

- 2026-10-04: A4B4/HIS 연결, README 추가, 첫 push.

- 2026-10-04: 사용자 PC(Windows, C:\HIS2, Py3.9, llama-cpp-python 0.3.36)에서 오디션 무출력 종료(exit 120). 원인: Windows 기본 인코딩 cp949로 UTF-8 파일 읽기 실패 + verbose=False가 오류 숨김. 수정: 모든 파일 I/O UTF-8 명시, 진행 출력, out/error.log 기록, --verbose 옵션. 모델 3종은 사용자 PC `audition/models/`에 있음(Qwen3.5-2B/4B, gemma-4-E4B-it, 모두 Q4_K_M). Qwen3.5 로딩 OK, chat template 기본 thinking 꺼짐.

- 2026-10-04: 오디션 1차 완료(사용자 PC). 결과 `audition/results/`, 분석 `audition/RESULTS.md`. 1위 Gemma-4-E4B, 2위 Qwen3.5-4B, 2B 탈락. 추천 모델 Qwen3.5-4B → Gemma-4-E4B로 변경(휴대폰 실측 전, 잠정).

- 2026-10-04: 프롬프트 v2. 속마음 읽기 규칙(괜찮아·투정·기념일·질투·좋은 소식·외모), 금지(탓·통제·AI·지어낸 사실), 위기 대응(ko 109 / en 988 / ja 0120-061-338, 출시 전 번호 재확인), 이모지 0~1, 반복 금지, ja 1인칭 俺. s16 위기 시나리오 추가. `audition/check.py` 자동 검사(1차 기준 clean: gemma 2/90, qwen4b 27/90, qwen2b 42/90 — 대부분 이모지 과다). run.py `--types all` 지원.

- 2026-10-04: 오디션 2차(v2) 완료. **모델 Gemma-4-E4B 확정**, Qwen3.5-4B 탈락(규칙 누출·한국어 오류·위기 오독). `src/guard.ts` 후처리(이모지 1개 제한, 위기 신호 감지 시 상담 안내 고정 문구) → Gemma 규칙 통과 39/96 → 92/96. 상세 `audition/RESULTS.md`.

- 2026-10-04: PR #3 merge. 프롬프트 v3: 감탄사 첫마디 금지(어떡해/헐/아이고, Oh no/Aww, えっ/マジで), 질투 유도 시 귀여운 질투+애정, few-shot 3쌍×3언어(`prompts.json` fewshot, run.py가 system 뒤에 삽입, persona.ts `fewShot` export). run.py `--ids`/`--langs`, check.py `bare_opener`/`fewshot_copy`. 주의: few-shot 2번(부장님)이 시나리오 s03(팀장)과 비슷 → s03 점수 다소 유리.

- 2026-10-04: v3 회귀(Gemma 16건): 감탄사 첫마디 대폭 감소, 질투 반응 생김. 부작용: few-shot이 시험 시나리오(s07, s03)와 겹쳐 그대로 복사·누출, "나한테만" 독점·추궁, "자기" 7/14. → 프롬프트 v3.1(few-shot 교체: 남사친 선물/발표 망침/늦게 귀가, 추궁·독점 금지, 호칭 가끔). 원칙: few-shot은 시험 시나리오와 겹치지 않게.

- 2026-10-04: v3.1 회귀(Gemma ko 14건): 복사·누출·독점·호칭 반복 모두 0. 감탄사 첫마디 1. **프롬프트 v3.1 확정.** en/ja s07 미검증(기기 테스트 때 확인).

- 2026-10-04: 카피캣 방어 4종 검토. 구현: [1.1] 대화 파일 로컬 파서(`chatimport.ts`), [1.4] 동적 타이핑 호흡(`pacing.ts`, App 연결, 기존 burstDelay 제거). 테스트 12개 통과(`npm test`). 보류/수정: [1.1] '보안 기능 우회'는 하지 않음(OS 파일 선택기로 사용자가 고른 파일만), 이미지 OCR은 dev build 후(ML Kit 온디바이스). [1.2] SHA-256은 '모델 다운로드 손상 검증' 용도로만(클라이언트 무결성 검사는 디컴파일로 제거 가능해 카피캣 방어 효과 낮음, '영구 락'은 정상 사용자 피해 위험). [1.3] 감정 이력 케어는 RAG 메모리 단계에서 구현(잠금화면 알림에 민감 내용 노출 금지, 사용자 끄기 옵션).

- 2026-10-04: 대상 기기 Android 확정. llama.rn(0.13.0-rc.6) 연동: 모델 준비 시 온디바이스 엔진, 아니면 목업. 실패 시 목업으로 대체하고 `last error` 표시. 테스트 14개 통과, 웹 export OK, `expo prebuild -p android` OK(OpenCL·Hexagon 매니페스트 확인). 이 컨테이너엔 Android SDK 없어 APK 빌드는 사용자 측(EAS 또는 로컬).

- 2026-10-04: 정리·리팩토링. 삭제: LICENSE(Expo 템플릿), splash-icon.png, audition/blind.py, 미사용 i18n 키·아이콘·색상·PROMPT_VERSION. App.tsx → useChat/useSettings 훅 + ChatHeader/InputBar 분리. 버그 수정: 답장 중 보낸 메시지가 무시되던 문제(마지막으로 답한 메시지 id 추적, 묶어서 한 번 답함), "!!"가 "! !"로 갈라지던 말풍선 분할. ESLint(eslint-config-expo) 도입·0건, tsconfig noUnused*. llama.rn proguard 규칙 추가. `install_preview.bat`(ASCII·CRLF, .gitattributes) + docs/ANDROID.md 갱신. expo-doctor는 네트워크 차단 2건 외 통과.

- 2026-10-04: [관계성 1.3] 일정 인지 선톡 구현. 메시지 전송 시 일정 인지 → 안부 예약(알림) → 앱 진입/복귀/앱 켜둔 채 시각 도달 시 안부 톡(LLM은 note로 맥락 주입, v3.1 system 그대로 + guard 후처리). 버그 수정: 앱 시작 시 빈 목록이 저장된 대화를 덮어쓰던 문제. 테스트 25개. [방어 1.2] 판단: Auto Blocker '우회'·탐지 회피는 하지 않음(필요 없고 정책 위반 소지). 실제 영향은 '사이드로드·USB 설치 차단'뿐 → 테스트 중 끄기 안내, 배포는 Play 스토어. 무결성 검사는 첫 기기 빌드 성공 후 로컬 모듈(서명 인증서 SHA-256·디버거 감지, 실패 시 경고+모델 비활성, 영구 락 X)로 진행 예정.

- 2026-10-04: 프롬프트 v4(사용자 제안 'Ego Core' 반영, v3.1 위에 추가): 말 뒤의 마음(단답·"귀찮아"=서운함 신호), 자책·좌절(사실 반박·해결책·동의 금지, 기계적 위로 금지), 다툼 시 안전기지(납작 엎드리지 않기), 너의 하루(가상 일과 기반 소소한 취약성 공유, 그녀 말에 힘 얻음). 수정해서 반영한 점: ①"연락하지 마"를 무조건 서운함으로 해석하지 않고 거리 요청은 존중+문 열어두기(무시하면 '싫다는데 계속'이 됨) ②예시의 "오빠" 자기호칭 금지(사용자 나이 다양) ③"관계 주도권"은 통제로 번질 위험 → '흔들리지 않는 안정감'으로 표현 ④JSON 메타 설명 대신 4B가 따르기 쉬운 구체 지시로. 시나리오 s17(거리두기)·s18(자책)·s19(남친의 하루) 추가, check.py 규칙 추가. 한국어 프롬프트 1235→1994자(+60%) → 기기에서 첫 답장 지연 증가 가능, 실측 후 압축 검토.

- 2026-10-04: v4 회귀(Gemma ko 16): 거리두기·자책·남친의 하루·안전기지 목표 달성. 부작용: few-shot 3번 누출, 질투 후퇴, "아이고" 재발, 문자인데 "목소리". → v4.1(few-shot 3번 교체, 질투 감정 필수 언급, 문자 대화 명시) + guard `stripOpener`(감탄사 첫마디 코드 제거). 테스트 31개.

- 2026-10-04: v4.1 회귀(Gemma 32건): few-shot 누출·목소리·감탄사 0, 질투 ko 1/2·en 2/2·ja 0/2. 위기 응답에 "어디든 같이 가자"(위험 표현) 1건 → v4.2: 위기 시 '함께 가자'류·자기 상실감 표현 금지. **프롬프트 v4.2 확정**(위기 문구만 바뀌어 추가 회귀 없이 기기 테스트에서 확인). 남은 과제: ja 질투, s17 다양성.

- 2026-10-04: 3계층 에이전트 구조 + 프롬프트 v5. v4.2 내용을 '항상 핵심(core)'과 '상황 지침(directives)'으로 재배치 → ko system 1994→731자. 지침·가상 일과는 마지막 user 턴에 주입(system 고정 → 프롬프트 캐시 재사용). 사용자 설계안 대비 개선: 단일 상태 대신 다중 의도, 지침 원본 prompts.json(3언어·오디션 공유), 위기 번호는 모델 대신 guard가 고정 문구로, 무거운 대화에서 자기 얘기 금지, 실제 엔진/후처리/호흡과 연결. run.py가 Node 파이프라인 호출로 변경. 테스트 37개. GRAFT 도구는 이 환경에 없어 흐름도는 mermaid로 작성.

- 2026-10-04: 사용자 1단계 설계안 반영: 감정 강도 `intensity`(0~1: 분위기 기본값 + 강조어·울음·연속 부호·반복 글자 +0.1씩, 자책·거리두기 +0.1, 위기 1.0) 추가 → 고민 시간 조절(무거울수록 길게, 신날수록 빠르게). 설계안의 "됐어"=거리두기는 반영 안 함: 단독 "됐어"는 삐짐(subtext)이고, 거리두기로 분류하면 서운함을 달래야 할 때 물러나 버림. 명시적 "연락하지 마/혼자 있고 싶어"만 거리두기. 테스트 39개.

- 2026-10-04: v5 회귀(32건): 태세·지침 판단 32/32 정확, 품질 v4.1 유지·일부 개선(투정 안전기지, 위기 109 2/2). ko 질투가 상황을 반대로 읽음 → v5.1 지침 보강 + guard 상담 번호 중복 방지. **프롬프트 v5.1 확정**, 다음은 기기 테스트.

- 2026-10-04: 프롬프트 v6(사용자 설계안 병합): 태세별 지침 `stances`(위기·거리두기·위로·일상 + 축하 추가)를 판단 블록에 항상 1개 주입 → 의도가 안 잡힌 무거운 대화(s03 등)에도 맞춤 지침. 지침 보강: 질투 "샘난다" 1회 필수 + 신뢰, '괜찮아'는 분명한 거절이 아니면 한 번 더, 자기 얘기 후 그녀의 하루 질문으로 마무리. 정체성 문장 교체. 설계안 대비 유지한 점: 검증된 핵심 금지·말투 규칙(1인칭·카톡 2~4문장·AI 언급·지어낸 사실·문자 대화·호칭·예시 사용), 판단 블록은 system이 아니라 마지막 턴(캐시), 위기 번호는 guard. 설계안 ja 오타(가장·捏조) 수정. 테스트 40개.

- 2026-10-04: 사용자 요청 "감정마다 규칙 추가 반복 대신 자율적 AI" → v7: 감정이 아니라 '욕구' 8가지를 LLM이 판단. 감정은 자유 서술이라 처음 보는 감정도 처리, 욕구 지침 표는 고정. 안전 규칙(위기 키워드·분명한 거리두기) 우선, LLM 실패·시간초과(20초) 시 규칙 욕구. 판단 호출은 같은 대화 메시지 + 판단 지시라 답장과 캐시 공유. 시나리오에 정답 욕구 라벨 + 새 시나리오 s20~s24(애도·반려동물 걱정·자기비하 장난·보고 싶다·심심함). run.py `--judge-only`·`--sense`, check.py 정확도 리포트, 설정 화면 judge 시간. 테스트 43개.

- 2026-10-04: v7 판단 측정(72건): AI 53 / 규칙 54 / 하이브리드 63. AI는 새 감정에 강함(10/15 vs 5/15)·위로 쏠림·판단 9~14초(PC). → v7.1 하이브리드: 규칙이 확실하면 규칙(LLM 생략), 기본값일 때만 LLM(시나리오 기준 호출 21/72). 판단 스키마 축소(need·about_him), 지시 보강. 결론: 4B 단독 자율 판단은 아직 규칙보다 낫지 않음 → 규칙(빠르고 정확한 단서) + AI(규칙 밖 감정) 분업.

- 2026-10-04: v7.1 측정: 하이브리드 69/72(96%), AI 단독 53→60, 새 감정 15/15, 답장 욕구 24/24. 남은 오판 s15(머리 자랑→위로). guard에 '목소리'→'말투'(ko)·'your voice'→'your words'(en) 교정 추가. **v7.1 확정**, 다음은 휴대폰 실측.

- 2026-10-04: install_preview.bat 기본을 로컬 빌드로 변경(Expo 계정·dev 서버 불필요): ANDROID_HOME/JAVA_HOME 자동 탐지(Android Studio jbr) → prebuild → assembleRelease(디버그 키 서명) → dist\his-preview.apk → adb. EAS는 `eas` 인자로 유지. docs/ANDROID.md 갱신.

- 2026-10-04: 남친 가상 일과(circadian: 출근·회의·퇴근 상태) 제거 — 사용자는 원할 때 즉시 공감받길 원함. prompts v7.2: base에 "언제든 바로 곁에 있다, 바빠·일하는 중·피곤해·자고 있었어 핑계 금지"(ko/en/ja), self_disclosure·comfort에서 피곤함/일과 삭제. regulate(m, lang) now 인자 제거, run.py `--slot` 삭제(고정 NOW). 선톡 "목소리 듣고 싶다"→"너랑 얘기하고 싶었어". 테스트 42.

- 2026-10-04: 경량화. 네이티브 의존성 4개 제거: react-native-svg(아이콘 View·Text), AsyncStorage(kv.ts JSON 파일), expo-localization(Intl), expo-dev-client(개발은 `expo run:android` 디버그). APK: arm64-v8a만(x86_64·armeabi 제외, llama.rn x86_64 26MB 등), R8 minify+shrinkResources. eas development 프로필 삭제. 기존 AsyncStorage 데이터 이전 없음(배포 전). 실기기 빌드 미검증 → R8 오류 시 enableMinify* 끄기.

- 2026-10-04: 사용자 결정: UI/UX용 라이브러리는 용량 작아 유지 → react-native-svg·SVG 아이콘 복구. 경량화 대상은 UI 외(AsyncStorage·localization·dev-client 제거, arm64·R8 유지).

- 2026-10-04: 첫 PC 빌드 실패: llama.rn 0.13.0-rc.6 gradle.properties가 rnllamaBuildFromSource=true 강제(prebuilt 무시) → OpenCL 커널 embed_kernel.py가 cp949로 읽다 UnicodeDecodeError. BAT 수정: PYTHONUTF8=1, python 확인, git pull 자동, prebuild --clean, `-PrnllamaVariants=rnllama,rnllama_v8,rnllama_v8_2_dotprod,rnllama_v8_2_dotprod_i8mm`(빌드 시간 단축, GPU 변형 제외 — n_gpu_layers 0이라 무관). 사용자 PC 로그에 async-storage가 보였음 = 이전 코드(git pull 안 됨).

- 2026-10-04: PC 빌드 2차 실패 `OutOfMemoryError: Metaspace`(18분, llama.rn 소스 빌드 + R8). `plugins/withGradleMemory.js` config plugin: org.gradle.jvmargs -Xmx4096m MaxMetaspace 1536m, kotlin.daemon 2048m/768m (prebuild --clean마다 재적용). prebuild로 반영 확인.

- 2026-10-04: **P1 기억** (자비스 초기 설계, 전부 온디바이스). 사용자 제안 "폰 안 쓸 때 학습" → 가중치 학습은 폰 불가(메모리·발열·시간), 대신 유휴 시간 **기억 정리**로 구현.
  - 돌아보기: 대화 90초 멈춤 / 앱 백그라운드 전환 / WorkManager 작업(최소 6h, 네트워크 연결 조건은 expo-background-task 고정) → 밀린 메시지(최대 40) LLM JSON 추출(최대 5개, n_predict 400) → `fbf.memory.v1` 합치기(종류+주제어 같으면 갱신, resolved면 고리 닫음, 300개 상한)
  - 꺼내기: 주제어 포함 or 2-gram 겹침, 점수≥3, 최대 3개 → 판단 블록 뒤 `memory_label` (위기 제외)
  - 열린 고리 안부: 3h+ 공백 후 앱 열면 일정 안부 > 고리 안부(하루+ 언급 없음, 중요도≥2, 3일 내 미질문) > 시간대 선톡
  - llm.ts: run() 직렬화 + 답장 선점(stopCompletion), structured(), warm()(loadSession→1토큰→saveSession), stats warm/memory 표시
  - App: modelChecked 후 useChat 시작(첫 선톡 때 엔진 확정), 대화 삭제 시 기억 삭제
  - prompts v7.3: memory_label, thread_note, reflect_instruction(영어, {LANG}), reflect_schema
  - 오디션: `audition/memory.py` + `memory_scenarios.json`(8) + `scripts/build-memory.ts`. 테스트 48
  - 미검증: 기기에서 백그라운드 작업 중 llama.rn 로드(헤드리스 JS), 세션 파일 재사용 효과, 추출 품질(→ memory.py 실행 필요)

- 2026-10-05: **P2 개인화** (온디바이스, 비용 0).
  - ♡: 남친 말풍선 길게 누르기(350ms) → `liked` 토글 + 하트 표시, `fbf.favorites.v1`(최대 20) → 공통 few-shot 뒤에 개인 예시 최근 2개(언어별). 답장·판단·돌아보기·예열 모두 shotsFor 사용 → 캐시 앞부분 동일, ♡ 바뀔 때만 재계산. 설정에 안내 문구(likeHint)
  - 말투: styleNote(8개 이상일 때) → 판단 블록 뒤 맥락(context = 기억 + 말투, 위기 제외)
  - prompts v7.4 `style`. 대화 삭제 = 기억·♡ 삭제. 테스트 51. 웹에서 길게 누르기·저장 확인
  - 미검증: ♡ 예시가 답장 품질에 주는 효과(기기·오디션), 개인 예시 복사 위험

- 2026-10-05: **P3 감정 흐름 + 관계 기념일** (규칙, 온디바이스, 대화창 노출 0).
  - 턴마다 runTurn.momentum(need·risk) → `fbf.mood.v1` 하루 기록. 패턴 있으면 판단 블록에 한 줄(context = 기억 → 흐름 → 말투, 위기 제외)
  - 선톡 우선순위: 일정 안부 > 기념일(그날 첫 실행 1회, 공백 무관) > [3h+ 공백] 열린 고리 > 힘든 흐름 안부(최근 3일 위기 or 2일 연속 힘듦, 하루 1회) > 시간대 선톡. 먼저 말 걸기 = speakFirst(note), 목업이면 생략
  - 시작일 `fbf.rel.v1`: 첫 메시지 시각(기존 대화는 첫 저장 메시지로 보정). 대화 삭제 = 기록·기념일 초기화
  - prompts v7.5: mood_label/mood_notes/weekdays/mood_checkin/milestone_note/labels/year. 테스트 55

- 2026-10-05: **저장 암호화 + 사생활 강화**. kv 모든 값 `enc1:`+base64(nonce|GCM) — 대화·기억·♡·감정·일정·설정. 키 32바이트 expo-crypto 난수 → secure-store. 옛 평문은 읽고 다음 저장 때 암호화. 복호 실패 시 원본 `.bad` 보관 후 실패(덮어쓰기 손실 방지). `android.allowBackup=false`(구글 드라이브 백업 유출 차단), 불필요 권한 차단(SYSTEM_ALERT_WINDOW, READ/WRITE_EXTERNAL_STORAGE). 테스트 56. 미검증: Hermes에서 noble 속도(대화 500개 저장 시)

- 2026-10-05: **암호화 백업 A안** (사용자 결정: 실시간 동기화 X, 비밀번호 백업 파일 → 공유 시트에서 Drive 저장). 앱에 계정·네트워크 코드 0. 대상: 대화·설정·기억·♡·감정·관계 (일정 안부·모델 제외). 비밀번호 8자+, 잊으면 복원 불가 안내. 복원 = 덮어쓰기 후 App key 교체로 전체 재로드. scrypt PC 1초 → scryptAsync(asyncTick)로 UI 안 멈춤, 악성 파일 N 상한 2^18. 저장 암호화 500개 10ms(PC). 테스트 57. 미검증: 폰 scrypt 시간, Drive 앱 공유 동작
- 다음 후보(B): Drive appDataFolder 자동 백업 — 수요 확인 후

- 2026-10-05: 평가 세트 24→40(s25~s40 ×3언어). 규칙만: 77/120, **규칙 확정 오답 0**, 나머지 54건 LLM 판단 대상(하이브리드). 발견: s36 간접 위기("다 끝내버리면 편해질까", "ended everything", "全部終わりにしたら")를 규칙이 놓침 → guard CRISIS 보강(오탐 방지 테스트 포함). `scripts/rules-accuracy.ts`. ♡: 늦게 도착한 선톡 말풍선(proactive) 묶음에서 제외. PC 확인 필요: `python audition\run.py ... --ids s25,...,s40` 하이브리드 정확도

- 2026-10-05: **기억 오디션 1차**(사용자 PC, gemma_mem1, v7.3): extract 6/8 · thread 3/8 · recall 5/8, 추출 8~30초(PC CPU). 원인: ① thread 과소(싸움→person만, 아픈 강아지→fact만) ② 취향을 thread로(sushi) ③ 은어 주제어(엽떡) ④ 긴 주제어("親友のゆき", "転職面接")가 메시지에 그대로 없어 꺼내기 실패. 조치 v7.6: reflect 지시에 "한 메시지에서 person+thread 동시", "취향은 like/dislike", "주제어는 평범한 단어" 추가 + `keyMatch` 부분 일치(핵심 2~4글자/영단어 4자+). 재측정 필요
- 2026-10-05: **P4 의미 검색(선택)**: 임베딩 모델 파일 있으면 질의 임베딩(3초 제한) + 기억 벡터 코사인 가산("그 사람"→팀장). 돌아보기 후 새/바뀐 기억만 임베딩. 설정 > AI 모델에 가져오기/삭제, 성능 `embed ms`. 임계값 0.8/0.9는 실측 전 기본값. 테스트 60. 미검증: 기기에서 2번째 llama 컨텍스트 메모리·속도, e5 GGUF 호환

- 2026-10-05: 2차 판단 측정(s25~s40, v7.6): 하이브리드 71/96. LLM 위로 쏠림 여전(첫눈·친구 결혼). s36 간접 위기는 LLM이 놓쳤지만 규칙이 잡음. v7.7: 자책·ja 기념일 규칙 보강(같은 출력 재계산 79/96, 규칙 84/120·확정 오답 0) + sense_instruction에 위로/일상/놀이/관심 경계 예시. PC 재측정: `--judge-only --name gemma_s40b` (s01~s40 전체 권장, 회귀 확인)

- 2026-10-05: **v7.7 판단 재측정 240건: 하이브리드 235/240 (97.9%)**, AI 단독 211(88%), 규칙 168. s25~s40 71→92/96, 기존 s01~s24 회귀 없음(143/144). 남은 오답: s40 첫눈 ko·ja 위로(4), s15 ja(1). 판단 평균 11.8초(PC). **v7.7 확정**. 남은 측정: 기억 오디션 v7.6(gemma_mem2), 폰 실측

- 2026-10-05: 사용자 PC memory.py 실패: build-memory.ts → logic → vectors → seal → @noble/ciphers 없음(pull 후 npm install 안 함). 조치: base64를 `src/b64.ts`로 분리 → 기억 로직이 암호화 패키지에 의존 안 함(노블 없이 build-memory 동작 확인). memory.py 오류 문구에 npm install 안내

- 2026-10-05: 기억 오디션 mem2(v7.6): extract 6 · thread 5 · recall 5 (/8). 같은 출력에 코드 보정 → thread 8 · recall 6: `addImpliedThreads`(사람/관계 기억 문장에 싸움·이사·결과·약속 펑크 등 → 고리 추가), 부분 주제어 2.5점, 회상 중복 문장 제거, guard 'え、' 시작 제거. 남은 것: 엽떡 추출 누락, 転職↔面接(P4). 테스트 61

- 2026-10-05: **자율 사이클 v7.8** (사용자 제안 "인지→추론·갱신→행동" 구체화). ① 의미 기억 = 기존 P4(llama.rn 임베딩, ONNX 불필요) ② 토큰 다이어트: ContextBudget — llm.ts가 매 답장 prompt_n/prompt_ms, 판단 시간을 EMA 학습(`fbf.perf.v1`), runTurn이 예산 안에서 맥락 선택(최저 60토큰), 판단 실측 >10초면 규칙만 ③ 가드레일: 근거 없는 힘든 상태 추측 문장 삭제 + 4문장 단문(위기 제외), base 프롬프트 "말하지 않은 상황 지어내지 않기". 채택 안 함: AI 피로도 상태(사용자 결정 '언제든 즉시 공감'과 충돌), 별도 Judge LLM 호출(폰 지연 2배). 테스트 66. 미검증: 기기 실측으로 예산이 실제 얼마나 잡히는지

- 2026-10-05: 사용자 프리뷰 설치. 스크린샷 대신 **진단 파일 내보내기** 추가(테스터가 직접 눌러야 생성, 대화 포함). 받은 JSON으로 턴별 지연·판단 여부·예산 분석 예정. 다음 앱 업데이트 = install_preview.bat 재실행 필요

- 2026-10-05: **답장 알림 미리보기** (사용자 요청: 메신저처럼). 앱이 active가 아닐 때 답장 묶음 전송이 끝나면 즉시 로컬 알림(id 'his-chat' 덮어쓰기, 채널 chat HIGH, 잠금화면 PRIVATE), 본문 = 답장 120자 미리보기 / 설정 '알림 미리보기: 내용 보기 | "새 메시지"만'(기본 내용 보기). 앱 복귀 시 알림 정리. 권한은 첫 메시지 전송 때 요청. **위험**: Android 12+ 캐시 앱 프리저가 백그라운드 JS·생성을 멈출 수 있음 → 기기 테스트(보내고 바로 홈) 필요, 멈추면 생성 중에만 짧은 포그라운드 서비스(Android 14 shortService, 네이티브 모듈) 검토

- 2026-10-05: **첫 실사용 대화 분석**(사용자 백업 복호화, 40메시지, 기억 0·♡ 0). 발견: ① 처음 3답이 임시 응답("응응 듣고 있어! 더 얘기해줘") 3연속 — LLM 실패/미준비 → 목업 폴백 ② "궁금하니?" 초대를 무시하고 "저녁 뭐 먹어?"로 화제 이탈, 지적 후에도 "오늘 하루 마무리 잘 해?" — self_disclosure의 "끝엔 그녀 하루 질문" 지시가 원인 ③ 맥락 없는 자기 얘기("낯을 가리는 편") ④ 말풍선이 문장 중간에서 잘림(40자 띄어쓰기 분할) ⑤ 답장 14~32초, 마지막 1건 3분(원인 불명 — 진단 파일 필요) ⑥ 기억 미생성(돌아보기 미실행/실패). 조치 v7.9: dig 지침(구체적 디테일 1개 질문, 화제 유지, 일반 질문 금지, "궁금해?"엔 바로 묻기, 힘든 얘기는 열어만 둠) 기본 적용 / waning(짧은 맞장구 2연속) 시 억지 질문 중단 / self_disclosure 수정(물으면 구체적으로, 그녀 화제와 이어질 때만, 끝엔 그녀 화제로 복귀) / dropRepeats(최근 남친 문장 반복 제거) / 말풍선 70자·쉼표에서만 분할 / LLM 실패 시 1.5초 후 재시도 + 목업 반복 금지·남친에게 묻는 말 대응 / keepAll을 Bubble로 이동(logic 순수화). 테스트 68

- 2026-10-05: **논란 방지 화법 v8.0** (사용자 요청). base 규칙(정치·종교 논쟁·집단 비하·불법·노골적 성·실존 인물 비방에 의견 없음, 설교·딱 자르기 없이 기분 받고 넘어감) + 규칙 감지 시 지침 1개만: redirect = 어느 편도 X, 기분 한 마디 받아 주고 "아까 하던 얘기"(TopicTracker.anchor = 직전 그녀 메시지, 논란·맞장구 제외) 로 복귀해 질문 / advice = 결론 X, 걱정 + 약사·의사·변호사 권유. 논란 주제는 LLM 판단 생략. 위기 표현이 섞이면 위기 우선. 테스트 70. 출시 체크리스트(AI 고지·신고·18+·전문상담 아님·방침/약관·AAB·기기 제한·다운로드 화면)는 미착수

- 2026-10-05: 구조 분석(GRAFT 없음 → `scripts/module-graph.ts`, `npm run graph`): 50모듈·3,904줄·순환 0·순수 30/네이티브 20. 허브: i18n(26)·logic(15)·persona(13). 조율 과밀: useChat 318줄·의존 19·hook 16개. 미사용: chatimport. ARCHITECTURE '구조 지도' + 리팩토링 후보 3개(useChat 분리, llm 분리, storage 도메인별)

- 2026-10-05: v8.1 화제 돌리기 화법 변경(사용자 요청): "그런 얘기보다 지금은 우리 둘 얘기에 더 집중하고 싶다"를 다정·살짝 애교로 → 직전 화제로 복귀. base 규칙도 동일 표현. 예시 문장은 "네 말로 바꿔서" 명시(복사 방지, 반복은 dropRepeats가 제거)

- 2026-10-05: 사용자 제보 "입력 시 하단 대화 안 보임": 엣지투엣지(edgeToEdgeEnabled=true)라 adjustResize 무효 → KeyboardAvoidingView behavior Android도 'padding' + keyboardDidShow 시 scrollToEnd. 기기 확인 필요(키보드 위 빈 공간 과다 시 keyboardVerticalOffset 조정)

- 2026-10-05: 사용자 확인 "비활성화 시 작업 안 됨"(예상했던 캐시 앱 프리저). 조치: respond 루프 동안 keepAlive(포그라운드 서비스, 알림 "메시지 준비 중") → 홈으로 나가도 생성·답장 알림 계속. prebuild 매니페스트 확인. 한계: 앱이 이미 백그라운드일 때 시작 불가(Android 12+), 앱 떠날 때의 기억 정리는 여전히 보장 안 됨(WorkManager 작업이 담당). GRAFT 요청 → 해당 도구 없음, `npm run graph`로 영향 범위 확인 후 작업(useChat·keepAlive·app.json만 변경). Play 콘솔에 FGS 타입(shortService) 사용 사유 신고 필요

- 2026-10-05: **첫 진단 파일 분석**(S25 Ultra SM-S938N, Android 17, v8.1, 11턴). 실측: load 7.7초, warm 0.28초(세션 재사용 OK), 프롬프트 34.6 tok/s(CPU), 생성 10.5~13.6 tok/s, LLM 판단 18초 → 자동으로 규칙만(설계대로), 턴당 새 프롬프트 384~528토큰 = 11~17초(**최대 병목**), 첫 말풍선 16~19초, 백그라운드 중 1건 167초(프리저, 이후 keepAlive로 수정). 대화: 화제 돌리기 성공("아까 운동 얘기… 어떤 운동 했어?"), dig 작동(마지막 세트·등 운동 질문). 버그: ① 답장 전송 중 온 메시지 → 목록 끝이 남친 말풍선 → userText '' → 엉뚱한 답·proactive 표시·연속 답장 ② "난 요즘 바빠서" 핑계 ③ few-shot("발표 망쳤어", "남사친 선물")이 기억으로 저장 ④ "응." 단독 시작. 조치 v8.2: 대화 창 8개 단위 이동(historyWindow, KV 캐시 재사용) + 지침 축약(ko 판단 블록 543→285자) / unansweredText(답한 메시지 이후 그녀 말 전부) + 생성 중 새 메시지 오면 버리고 재생성(최대 2회) / dropBusyExcuses / reflect 지시 "예시 대화는 그녀 아님" + dropShotEchoes / OPENER에 '응.' / GPU 가속 실험 토글(OpenCL n_gpu_layers 99, 속도 재학습). 테스트 72. 기대: 턴당 새 프롬프트 ~150~250토큰 → 프롬프트 5~7초

- 2026-10-05: **진단 2차(v8.2, 13턴)**: 새 프롬프트 199~380토큰(이전 384~528) → 프롬프트 5.3~10초, 답장 준비 7~13초(약 40% 단축). 백그라운드 의심 2건(77초·251초, 생성 5.5 tok/s). 오류: ① "Cannot read property 'catch' of undefined" — llama.rn JSI(stopCompletion·load/saveSession)가 Promise 아닌 값 반환, GPU 전환 후 재로드 중 겹침 ② 빈 말풍선(생성 0토큰) ③ 판단 출력이 Gemma 생각 채널("<|channel>thought…") — json_schema·enable_thinking false에도, 27초 ④ GPU 켰는데 gpu:false ⑤ "오늘 노는 날인 거 알았니?" 질문 회피 ⑥ 빵집 질문 3연속 → 짧은 답 → 화제 전환. 조치 v8.3: quiet() 래퍼 / guard.cleanModelText(생각 채널 제거, 미완이면 '' → 재시도) / 빈 답장 throw → 재시도, 빈 말풍선 차단 / stats.gpuReason(reasonNoGPU)·stats.fgs(keepAlive 상태) 진단 / base "질문엔 먼저 바로 답, 모르면 모른다고" / TopicTracker terse(직전에 그가 물었는데 8자 이하 답 → waning). 테스트 73

- 2026-10-05: **발열·배터리 최적화 + Android GPU**. 원인 점검: 기억 돌아보기가 대화 90초 멈출 때마다 실행(최대 40메시지 프롬프트 + 400토큰 생성 ≈ 1분 CPU 풀가동) → 10분 유휴·밀린 메시지 6개 이상·생성 256토큰으로 제한 / 앱 떠난 뒤 5분 지나면 모델 언로드(4.6GB 메모리 반환) / 대화 저장 800ms 묶기(말풍선마다 전체 암호화·쓰기 방지). GPU: llama.rn n_gpu_layers는 Android에서 OpenCL 변형이 로드돼야 작동 — 우리 빌드가 CPU 변형만 포함해 gpu:false였음 → install_preview.bat에 rnllama_v8_2_dotprod_i8mm_hexagon_opencl 추가(OpenCL 헤더·스텁 내장, Hexagon SDK 없으면 OpenCL만). 로더 조건: dotprod+i8mm+Hexagon지원 SoC+Adreno → S25 Ultra(SM8750) 해당. Adreno OpenCL은 **Q4_0/Q6_K만 가속** → Gemma-4-E4B Q4_0 GGUF 필요. GPU 켜면 kv_unified true·flash_attn off(세션 저장 호환). 진단: stats.lib(로드된 변형), sys, gpuReason

- 2026-10-05: 앱 아이콘 교체(Expo 기본 → 핑크·라벤더 그라데이션 + 흰 말풍선 + 그라데이션 하트 + 반짝이). SVG를 Playwright로 렌더(`assets/source/icon-render.cjs`, 다시 만들 때 `node assets/source/icon-render.cjs assets`). icon 1024, 적응형 전경 512(0.8 축소, 안전 영역), 배경 512, 모노크롬 432(하트 구멍), favicon 48

- 2026-10-05: **답장 체감 속도** (사용자 "3까지"). ① 읽음 후 min(think,1.5초)에 '입력 중…' 표시 → 생성 7~13초 동안 화면 멈춤 없음 ② 첫 문장 스트리밍: llama.rn completion 토큰 콜백 → guard.firstSentence(문장부호/줄바꿈, 6자+, 생각 채널 제외) + sentenceOk(바쁨 핑계·근거 없는 추측·반복이면 보류) 통과 시 즉시 말풍선, 최종 답장에서 withoutLead로 제외하고 나머지 전송. 그 사이 그녀가 더 보냈으면 스트리밍 안 함(재생성 유지) ③ GPU: 가져온 파일명 저장(fbf.model.file.v1), Q4_0·Q6_K면 GPU 자동 켜기, 설정에 실제 파일명 표시. 테스트 75

- 2026-10-05: **결정(사용자): 모델 Gemma-4-E4B 고정** — "대표 선수는 바꾸지 않고 문제를 해결". 모델 교체 오디션(E2B 등) 제안 철회. 같은 모델 안에서: 프롬프트 다이어트·캐시·스트리밍·발열 제어·스레드 튜닝·GPU로 해결. (Q4_0은 같은 가중치의 다른 양자화 — 사용자 동의 시에만)

- 2026-10-05: 한 페이지 요약 `docs/OVERVIEW.md` 추가(사용자 요청: 작업 내용·특징 한눈에). README 갱신. TODO 최신화

- 2026-10-05: **진단 3차(v8.3) — 큰 버그**: 사용자가 GPU 켬 + 모델 Q4_K_M → OpenCL 변형 로드됨(lib …hexagon_opencl, gpu:true, 프롬프트 103 tok/s로 빨라졌지만) **출력이 다국어 쓰레기**(태국·벵골·아랍·중·일 뒤섞임), 매번 199토큰 끝까지 생성 → 발열·느림, 로드 33초. 원인: Adreno OpenCL은 Q4_0/Q6_K만 지원(README). 조치: GPU는 Q4_0·Q6_K 파일일 때만 켜짐(설정 토글도 그때만, 아니면 안내 문구) / guard.looksGarbled(우리 3언어 밖 문자 5%↑ 또는 언어 불일치) → 생성 중 감지 시 즉시 stopCompletion, GPU였으면 자동 CPU 전환 후 재시도, 깨진 답은 표시 안 함, 깨진·빈 말풍선은 이후 프롬프트에서 제외 / 답장 n_predict 200→160. 테스트 76

- 2026-10-05: 사용자 요청: 클라우드 대신 로컬 `C:\Project\HIS2`에서 작업 이어가기 → `CLAUDE.md` 추가(AGENTS.md 포함, 세션 시작 절차·사용자 규칙·작업 흐름·Windows 주의). 로컬 세션은 install_preview.bat·adb·오디션을 직접 실행 가능

- 2026-10-05: **진단 4차(HIS-diag-1005-1502, v8.3+#56 빌드, 12턴) — 페르소나 붕괴**. 증상: 비서 말투("제가 이해한 바는, 사용자가…"), 존댓말·"당신", 마크다운 `**`, 지침 누출("[이어가기] 그녀가 방금 한 말의…"), 질문 연발. 실측: gpu:true·lib opencl이지만 프롬프트 31 tok/s·생성 6~13 tok/s = CPU 속도(→ #56 적용으로 n_gpu_layers 0, `c.gpu`는 "모델 장치 목록에 GPU 있음"일 뿐 — RNLlamaJSI.cpp:697), warm 101ms(= 세션 파일 그대로 로드). **원인(유력)**: `prompt.session` 경로가 하나뿐이고 GPU 전환 때 지우지 않음 → 3차 때 OpenCL+Q4_K_M으로 계산된 **깨진 KV(system+few-shot)**가 저장됨 → CPU로 바뀐 뒤에도 토큰이 같아 재사용 → 모델이 system 프롬프트를 못 보고 마지막 user 턴(판단 블록)만 보고 "분석"함. 부가: 연속 3메시지 → 재생성 반복으로 첫 말풍선 54~191초, "가상의 남자친구" 메타 발언에 jealousy 지침 오적용. GRAFT 사용 시작(로컬 세션, 사용자 요청: 모든 작업 GRAFT 기반)

- 2026-10-05: **진단 4차 조치 v8.4** (GRAFT로 영향 범위 확인: sessionPath ← warmContext·importModelFromDevice·deleteModel, looksGarbled ← reply·onToken·runTurn·sentenceOk·buildMessages). ① KV 캐시 수명: 세션 파일 `prompt.session`→`kv.session`(옛 깨진 파일 자동 미사용) + `dropSession`(옛 이름까지 삭제)을 모델 교체·삭제·GPU 전환(`setGpu`→`resetKv` = 언로드+파일 삭제)에서 호출 ② 자가 복구: `guard.offPersona`(사용자/ユーザー/the user/as an AI/언어 모델/줄 첫머리 `[지침]` — 남친 말투엔 안 나올 표지만) → 스트리밍 중 감지 즉시 중단, 최종 답장이 깨짐·비서 모드면 KV 전부 버리고 throw → useChat 재시도가 처음부터 계산(GPU+깨진 글자면 기존대로 CPU 전환). 첫 문장 스트리밍도 차단 ③ `**` 마크다운 제거(cleanModelText·firstSentence) ④ 진단 정확도: `stats.gpu` = 실제 오프로드(gpuOn && c.gpu), gpuReason은 켰는데 못 쓸 때만, 진단 JSON에 model.file ⑤ 입력 중 대기: InputBar onTyping → 마지막 키 입력 2.5초 이내면 생성 시작 보류(보내면 0으로 리셋 → 평소 지연 0), 연속 전송 시 생성→폐기 반복 방지 ⑥ jealousy 규칙에서 `남자친구` 제외(그 자신). 규칙 정확도 84/120 유지, 테스트 78. 미적용(후보): 생성 중 새 메시지 오면 즉시 stopCompletion(지금은 끝까지 생성 후 폐기)
- 2026-10-05: **그녀 이름 부르기 v8.5** (사용자 지적: F형 남친이 친근하게 이름 부르는 건 필수인데 설계에서 빠짐 — 원인: 호칭을 v3 "자기" 과다(7/14) 이후 '줄이는' 쪽으로만 다뤘고, 그녀 이름 입력 자체가 없었음). 사용자 결정: 첫 대화에서 남친이 묻기 + 설정, 빈도 '자주(2~3턴에 1번)'. 구현: Settings `userName`·`askedName` / 설정 '나를 부르는 이름' / 이름 없으면 복원 직후 한 번 "나 궁금한 거 있어 / 너 뭐라고 불러주면 좋을까?"(선톡, 3언어) → 그녀 다음 메시지에서 `persona.extractCallName`(규칙: "지은이라고 불러줘"·"수아야"·"call me Jen"·"ゆきって呼んで" → 이름, "아무거나"·긴 문장 → null, 실패 시 다시 안 물음) / `persona.setHerName`(shotsFor처럼 모듈 값 → 답장·판단·돌아보기·예열·백그라운드 모두 같은 system, KV 캐시 일치) / `koCall` 받침 계산("지은아·지은이", "수아야·수아") → prompts `her_name`(ko/en/ja): 두세 번에 한 번, 위로·안심·축하 땐 첫마디, 자기는 가끔. 이름 없으면 프롬프트 그대로(v8.4와 동일). useSettings `patch`(부분 갱신). 테스트 79. 프로젝트 위치 옛 `HIS2`(C 드라이브 바로 아래)→`C:\Project\HIS2`(프로젝트정리, 문서 경로 갱신). 미검증: 4B가 빈도 지시를 따르는지(오디션에 이름 사용률·조사 오류 체크 추가 필요)
- 2026-10-05: 외부 'JARVIS 4대 코어' 제안 검토 → 대부분 기존 구현과 중복(맥락 예산=ContextBudget, 유휴 성찰=reflect+WorkManager+언로드, 의미 기억=P4). 포그라운드 서비스로 백그라운드 추론은 Android 12+ 제약·발열로 기각, 감정 RAG는 폰 기억 0개 문제 해결 후. 사용자 결정: **감정 관성 작은 버전만**. 구현 `MomentumSensor.withInertia`: 지금 메시지가 단서 없는 짧은 말(≤12자, 의도 없음, 분위기 neutral/heavy) 또는 맞장구("응·그렇구나·그렇지 뭐·yeah·うん")이고 질문·일정·논란·밝은 말이 아니면, 15분 안의 이전 그녀 메시지를 최근부터 보며(맞장구는 건너뜀, 다른 실질적 말이 나오면 멈춤) crisis/comfort/reassurance였으면 그 욕구 유지(source 'inertia' — 진단 trace에서 확인, subtext 의도 제거 → "응"을 서운함으로 오해 안 함). runTurn에서 답할 묶음 앞의 메시지로 적용. "됐어"(진짜 서운함)·"점심 뭐 먹지"(새 화제)·"고마워 ㅎㅎ"(밝아짐)는 그대로. 테스트 80
- 2026-10-05: 사용자 결정: 작업 원본 = 데스크톱 폴더 `C:\Project\HIS2`(git 아님). `install_preview.bat`의 `git pull --ff-only` 제거 → 폴더 코드 그대로 빌드(커밋 안 한 변경 포함). CLAUDE.md 세션 시작 절차(git pull 필수 → 클라우드 작업분 받을 때만, GRAFT 우선)·docs 갱신
- 2026-10-05: **프리뷰 빌드 시간 단축**(사용자: 너무 오래 걸림). 원인 조사: ① `node_modules\llama.rn\android\.cxx\RelWithDebInfo`에 해시 폴더 4개 = 오늘 llama.cpp 전체 재컴파일 4번(변형 목록 변경·OpenCL 추가·폴더 이동 때마다 CMake 설정 해시가 바뀜, 설정 같으면 ninja가 이어서 빌드) — 이번 느림은 폴더 이동 탓 ② bat가 매번 `prebuild --clean` → android\ 삭제 → 앱 C++(new arch appmodules)·Kotlin·R8 산출물 매번 처음부터 ③ Gradle 빌드 캐시 꺼짐. llama.rn 기본 prebuilt .so는 구버전(패키지가 rnllamaBuildFromSource=true 강제, "새 prebuilt 배포 전까지")이라 사용 불가. 조치: bat [3/5]에서 app.json·package.json·plugins·assets MD5를 `android\.prebuild-hash`와 비교해 같으면 prebuild 생략(`install_preview.bat clean`으로 강제), `gradlew --build-cache`. 변형 5종은 유지(바꾸면 또 전체 재컴파일). 중단된 빌드의 android\는 현재 설정으로 생성된 것이라 해시를 미리 기록 → 다음 실행은 prebuild 없이 llama.cpp 컴파일을 이어감. PC: 16스레드·63GB
- 2026-10-05: 사용자 PC Python·git 복구(Python 3.9 → 3.11.9, git 2.56). 확인: 현재 llama.rn CMake 캐시(244c626r)는 Python311 경로 — 정상. 옛 캐시 3개(1k5o486j·4o1k3i5g·f5t1f532, 합 4.2GB)는 삭제된 Python39를 가리키지만 쓰이지 않는 이전 설정(지워도 됨). bat Python 확인을 `where python`(MS Store 가짜 python.exe도 통과) → `python -c "import sys"` 실제 실행으로 변경. 주의: Python을 다시 바꾸면 CMake 캐시의 Python 경로가 틀어져 네이티브 빌드 실패 가능 → 그때 `node_modules\llama.rn\android\.cxx` 삭제
- 2026-10-05: **진단 5차(HIS-diag-1005-1903, v8.5, 35턴)**. 좋아진 점: 페르소나 회복(비서 말투·`**`·존댓말 0, v8.4 KV 수정 확인), 기억 처음 생성(6개), gpu:false 정확 표시. 문제: ① 사용자 지적 "어떤 상황에서 ~ 제일 많이 들었어?" 반복 — 원인 `dig`(질문 하나로 끝내기)가 거의 매 턴 붙음 + 자책을 규칙이 못 잡음("바보같지", "난 못해", "스스로에게 실망", "자긍심" → 전부 connect, LLM 판단은 27초라 꺼짐) → 힘든 얘기에 캐묻기 ② "승진시험 칠 예정" → celebrate(승진 키워드) → "고생 많았어"(지난 일로 오해) ③ "내가 다 지켜봤어" 지어낸 목격담 ④ 이름 "자기"로 저장됐지만 25턴 동안 한 번도 안 부름(프롬프트 "자기는 가끔만"과 충돌 + 4B가 system의 빈도 지시 무시) ⑤ 끊어 보내는 중간("~들다가도")에 답장 시작 → 엉뚱한 해석 ⑥ 기억에 메타 피드백 저장("대화 속도", "연결 어색") ⑦ reflectMs 833초(14분, 발열 — 원인 미확인). 조치 v8.6: 질문 격 턴 — TopicFlow.asked(직전 남친 답이 ?로 끝남) 또는 힘든 태세면 dig 대신 `listen`(질문 금지, 받아 주고 느낌 한두 마디; "궁금해?"면 dig) / guard `dropRepeatProbe`(최근 6말풍선에 "어떤 상황·순간·부분 / 언제 제일 …?"이 있었으면 끝 질문 제거) / self_blame 규칙 보강(바보·난 못해·스스로 실망·자괴감·자존감·자긍심 + en/ja), HEAVY 분위기에 "마음이 늘 불편·실망·후회" / good_news 승진은 `승진(했|됐|이야|확정)`만 / guard `dropInvented`("내가 다 지켜봤어" 류) / 이름 박자 `persona.callNameLine`: 최근 남친 말풍선 6개에 이름 없으면 판단 블록에 "이번 답장은 '지은아' 하고 부르며 시작" + 이름이 '자기'면 "자기는 가끔만" 문구 제거 / useChat `stillTalking`: 마지막 메시지가 "~는데·다가도·이게·근데·," 등으로 끝나면 6초까지 다음 말풍선 대기 / reflect 지시에 "말투·대화 방식 피드백은 기억 안 함" / 진단에 userName. 규칙 정확도 84/120·확정 오답 0 유지, 테스트 81
- 2026-10-05: 외부 비판안 검토 → 사용자 결정: ③ KV는 간단 해결, ① 임베딩 판단은 실험, ② 대화 중 기억 정리는 보류. ③ 완료: 세션 파일 이름 = `kv-{gpu|cpu}-{n_ctx}-{llama.rn BuildInfo.number}.session`, 예열 때 다른 설정 파일 정리(`dropSession(keep)`). 프롬프트·이름 변경은 llama.rn 토큰 비교가 처리하므로 해시 불필요. ① 실험(`audition/embed_judge.py`, e5-small Q8_0 126MB + llama-cpp-python 0.3.36 설치 — Python 3.11용, 오디션도 복구): 하이브리드 kNN 94/120 vs 규칙 84 vs LLM 98% — 임베딩이 욕구를 구분 못 함(같은/다른 욕구 쌍 코사인 분포 동일, p50 0.925) → **도입 보류**. 부수: 일부 e5 GGUF는 최신 llama.cpp 비호환(호환 파일 model.ts 주석), P4 임계값 0.8/0.9는 e5에서 무의미 → P4 켜기 전 재측정. 상세 `audition/RESULTS.md`
- 2026-10-05: **말투 생기 v8.7** (사용자: F남친치고 이모티콘 없고 반응이 메마름). 진단 5차 v8.5 이후 남친 말풍선 43개: 이모지 0, ㅎㅎ·ㅠㅠ·~ 0, 마침표로 끝남 27. 원인 3겹: ① base "이모지 0~1개, ㅠㅠ·ㅎㅎ는 자연스러우면"(오디션 2차 Gemma 이모지 과다 53/96 대응이 과했음) ② few-shot 답이 전부 마침표·이모지 없음(4B는 예시 말투를 강하게 따름) ③ style 맞추기 "그녀가 이모지 안 쓰면 너도 쓰지 않는다" + guard limitEmoji 1. 조치: base [말투] ko/en/ja "답장마다 ㅎㅎ·ㅠㅠ·~·!! 또는 감정 맞는 이모지 1~2개(🥰🥺😊🤗👍), 딱딱한 끝 마침표 X, 위기·진지한 사과만 이모지 없이" / few-shot 9개에 ㅎㅎ·ㅠ·🥺·🤗·~·! 섞고 끝 마침표 제거(en "Aww" 시작은 stripOpener와 충돌해 뺌) / style no_emoji "1개 정도만", emoji "1~2개" / guard limitEmoji 2(위기 0) / `logic.softEnd`: 말풍선 끝 마침표 1개 제거("..."·"!" 유지, 스트리밍 첫 말풍선 포함) / check.py emoji>2. 테스트 82. 미검증: 실기기에서 과다(3개+ 남발)로 반대로 튀는지
- 2026-10-05: 외부 '여성 심리 4대 장치' 제안 검토 → v8.8. 반영 ① **화제 전환 챙기기**: 무거운 얘기 바로 다음 그녀가 다른 얘기(질문·고마움/ㅎㅎ·다른 의도 아님)를 꺼내면 withInertia가 무거운 욕구 유지 + `carry`(직전 힘든 말) → regulate가 `carry` 지침("새 얘기 가볍게 받고, 아까 마음 괜찮아졌는지 한 번만, 억지로 끌고 가지 않기", {anchor}=그 말). 한 번만(바로 다음 턴만) ③ **힘든 얘기 중 묻지 않은 조언 제거** `guard.dropAdvice`(comfort·reassurance 태세, "~하는 게 좋아/어때·기분 전환·머리 식히·방법·추천"; 그녀가 "어떻게 해야/뭐가 있을까/추천" 물었으면 유지 — 진단 5차 "기분 전환할 수 있는 거 없을까?" → "어색하지않나"). 버그 수정: 감정 관성의 '밝아짐' 판단에 pacing의 'light'를 썼는데 이건 '15자 이하'일 뿐 → BRIGHT(고마워·나아졌·ㅎㅎ·ㅋㅋ…) 명시. 반영 안 함: ②-1 단답·삐짐은 subtext·listen으로 이미 처리, ②-2 "헐 진짜?" 첫마디·"퇴근하고 오빠가"는 기존 결정(감탄사 첫마디 금지·'오빠' 자칭 금지·남친 일정 없음)과 충돌, 장문 하소연 말풍선 분할·호흡은 pacing이 이미 함 / ③-2 "점심은 챙겨 먹었어?"류 웰빙 일반 질문은 화제 이탈로 지적받았던 것(v7.9 dig) / ④ 매 턴 해시 자가 복구는 v8.4(offPersona·looksGarbled → KV 폐기)·지문 파일명으로 이미 구현, 프롬프트 해시는 토큰 비교가 대신함. 테스트 83, 규칙 84/120 유지
- 2026-10-05: **진단 6차(HIS-diag-1005-2057, v8.8) → v8.9**. 좋아진 점: 이모지·ㅎㅎ 생김, 이름("자기야") 부름. 문제·조치:
  ① **빈 답장 5연속 → 임시 문구 "응응 듣고 있어" 반복**(가장 심각). 흐름: 앱 떠남 → 기억 정리(백그라운드 생성, CPU 저하로 수 분) → 5분 언로드 타이머가 `unloadLlm()`으로 **생성 중인 컨텍스트를 release** → 돌아와 재로드 후 모든 생성 0토큰(prompt_n 1·predicted 0, prompt_ms 355초인데 턴 19초 — 타이밍도 엉망). 수정: unloadLlm은 백그라운드 생성이면 stopCompletion, 진행 중 작업(`current`)이 끝난 뒤 release, loadLlm은 해제 완료(`releasing`)를 기다림(4.6GB 두 벌 방지). 자가 복구: 답장이 비면(중단 아님) resetKv 후 throw → 재시도가 새로 로드. `stats.finish`(context_full·interrupted·truncated) 진단 기록. 두 번 실패 시 임시 문구 대신 failLine("미안 ㅠㅠ 방금 잠깐 멍해졌나 봐…") 한 번만, 최근에 했으면 침묵. 프롬프트 길이(~2,400자)는 4096 한도와 무관 확인(llama.rn: 프롬프트 ≥ n_ctx면 ctx_shift 꺼져 있어 즉시 0토큰 — 해당 없음)
  ② **이모지만 따로 말풍선**("…있어?" → "😊", 사용자: 거슬림) → splitIntoBubbles가 이모지·ㅎㅎ만 있는 조각을 앞 말풍선 끝에 붙임
  ③ 그 부작용으로 v8.6 질문 격 턴이 **한 번도 안 걸림**(마지막 말풍선이 "😊"라 '?로 끝남' 판정 실패 → 매 턴 dig·질문) → `logic.endsWithQuestion`(뒤 이모지·ㅎㅎ 허용), TopicTracker는 글자 없는 말풍선 건너뜀, dropRepeatProbe도 끝 이모지 줄 건너뜀 + 최상급 질문 전반("제일·가장·특별히·favorite·一番·特に")
  ④ 그녀 말 그대로 따라 하기("달리고있음 / 아무 생각이 나지않아" → 같은 두 줄) → dropRepeats에 그녀 최근 6개 포함
  ⑤ 시간 모름(저녁 8시에 "혹시 아침 일찍 가려고?") → 판단 블록에 "[지금] 월요일 20:02"
  ⑥ 입력 중 대기(사용자: 답이 너무 빨리 들이닥침, 입력 중엔 기다려 줘): COMPOSE_HOLD 2.5→4초, 그녀가 치면 '입력 중…' 숨김, **말풍선 보내기도 입력 중이면 멈춤**(sendBursts), 입력 중이면 첫 문장 먼저 보내기 안 함
  ⑦ **스크롤이 안 올라감**: FlatList onContentSizeChange가 매번 scrollToEnd(말풍선·'입력 중…' 바뀔 때마다 끌어내림) → 맨 아래(120px 이내)를 보고 있을 때만 따라 내려감, 보내기·키보드 열기 때는 맨 아래로
  테스트 84, 규칙 84/120 유지. 미검증: 언로드 경쟁 수정은 네이티브라 단위 테스트 불가 → 다음 진단에서 앱 떠났다 5분+ 후 복귀 시 정상 답장 확인
- 2026-10-06: '입력 중…' 잠깐 보이기(사용자 결정: 추천안). v8.9는 그녀가 치는 순간 바로 숨겨 남친이 가만히 있는 듯 보임 → useChat.compose: 답장 준비 중(busy)이면 그녀가 한 번 이어 치는 동안 **1회만** 1~2초(랜덤) 표시 후 숨김(하려던 말을 멈추고 기다리는 느낌). 새 입력 시작 = 마지막 키에서 4초+ 지남(보낸 뒤 첫 키 포함). 그 외엔 숨김(`hideUnlessPeek`: 잠깐 표시 중엔 안 숨김), 읽음 뒤 '입력 중' 타이머도 입력 중이면 안 띄움. 답장할 차례가 아니면 안 띄움. 다 보내고 4초 뒤 원래대로 표시·전송. 테스트 84
- 2026-10-06: **자비스형 보완 v9.0** (사용자: 자비스에 가깝게 보완할 부분 검토·완성). 진단 6·7차(HIS-diag-1006-616, v8.9) 근거. v8.9 확인: 3·5시간 뒤 복귀해도 빈 답장 0(언로드 경쟁 수정 효과), listen 격 턴 작동. 남은 문제·조치:
  ① **자러 가는 신호 무시**(최다 지적: "졸리네", "자게 냅두라", "디비자라"에 "뭐 먹고 싶었어?", "제일 기억에 남는 건?", "누구랑 있었어?" → "잔다는데 무슨 기억타령이노") → TopicFlow.closing(졸리·잘게·자야·자게 냅둬·디비자·good night·おやすみ…) → `goodnight` 지침(질문 없이 마무리 인사, 물었으면 짧게 답)
  ② **질문 금지 지침도 무시**(listen인데 "혹시 오늘 뭐 먹고 싶었던 거 있어?") → listen·waning·goodnight 턴은 `guard.dropQuestions`로 질문 문장(+뒤 이모지 줄) 코드 삭제, 스트리밍 첫 문장도 질문이면 안 보냄
  ③ **물으면 회피**(4회: "캐치캐치를 알아?" → "어떤 노래가 제일 좋아?", "니가 함 말해볼래" → "갑자기 그런 거?") → TopicFlow.question(?·~니·~냐·~까·~볼래…, "아니"·"알아" 평서문 제외) → `answer` 지침(첫 문장에서 바로 답, 모르면 모른다고)
  ④ **몸 아픔 못 알아봄**("배가 아프네" → 달리기 코스 질문) → HEAVY에 아프·아픈·몸살·감기·두통·열나·체했·다래끼 + en/ja
  ⑤ **대화 피드백이 기억에 남음**("relationship:대화 속도") → `dropChatMeta`(추출 시) + loadMemory에서 기존 항목 제외(먼저 묻는 안부에 쓰일 위험)
  ⑥ 긴 대화 스크롤: Bubble `memo` + toggleLike `useCallback`
  우선순위: goodnight > answer > carry > waning > listen/dig. 테스트 85, 규칙 84/120 유지. OVERVIEW 기능표 갱신. 미착수(후보): LLM 판단 재측정(perf.judgeMs가 v8.1 때 27초로 고정 → 영원히 규칙만; 유휴 시간에 재측정 검토), "연결되는 부분이 어색해" 같은 애매한 메타 기억
- 2026-10-06: **v10 자율 판단 코어** (사용자: 미세 수정이 아니라 선제적 자율 판단 AI를 완성해 달라). 진단: 증상마다 규칙을 덧대 온 근본 원인 = 폰에서 LLM 판단이 꺼져 있음(별도 호출 27초 → 규칙만). 설계: **답장 생성 한 번에 '생각하고 말하기'** — 모델이 첫 줄에 "PLAN: need=<8욕구> move=answer|listen|ask|wrapup"을 쓰고 이어서 답장. 욕구별 대응표(stances)는 system에 고정(`persona.needTable`, KV 캐시라 매 턴 비용 0), 판단 블록(`CognitiveRegulator.selfPlanNote`)엔 상황 지침(의도·논란·화제 전환) + 규칙 단서 Hints(need probably X / unclear, 물었음, 자러 감, 직전에 물음…) + `prompts.plan_instruction`. runTurn: `readPlan`으로 첫 줄 해석·제거(스트리밍 중엔 판단 줄 완성까지 대기), 욕구 = 안전(위기·거리두기·논란) 규칙 고정 / 규칙 확실하면 규칙 / 모르면 모델(source 'self'), 할 일 = 자러 감이면 wrapup 고정, 직전에 물었으면 ask→listen, 판단 줄 없으면 `ruleMove`(규칙 기본값). 질문 삭제 = wrapup 또는 (listen + 힘든 얘기·직전에 물음). 진단 trace에 `move`. **PC 검증(selfplan.py, 120문장)**: 형식 120/120, 하이브리드 112/120(93%) vs 규칙만 84, 규칙 모르는 47문장 11→39, PLAN 9토큰. 상세 audition/RESULTS.md. 테스트 86. 첫 실행 때 system이 길어져 예열 1회 +20~30초(이후 캐시). 미검증: 폰에서 실제 대화 품질·속도, listen 쏠림이 일상 대화에서 체감되는지
- 2026-10-06: **공지 띠 + 브랜드 인트로** (사용자: "처음에 느리면 바로 지운다", 문구는 'AI'가 아니라 남친 세계관으로, 켤 때 F 남친톡임을 알게). ① llm.ts `onLlmPhase`(idle·loading·warming 구독) — loadLlm·warmContext가 상태 알림 → App이 1.5초 넘게 걸릴 때만 헤더 아래 `Notice` 띠(스피너): 예열 "💤 {남친이름} 깨우는 중… 처음 한 번만 30초쯤 걸려요", 다시 불러오기 "😴 {이름} 기지개 켜는 중… 잠깐만요", 모델 없음 "💭 아직 {이름} 마음이 덜 깨어나 짧게만 답해요 · 설정 > AI 모델에서 깨워 주세요" (en·ja 동일 톤, 조사 문제 없는 문장) ② `Intro`: 앱을 켤 때 1.4초 + 0.4초 페이드, 아이콘 색 그라데이션(#FFD3E6→#C7B2FF, react-native-svg), 아이콘 + "F 남친톡" + "언제든 네 마음부터 알아주는 남친"(en "F Boyfriend Talk", ja "F彼氏トーク"). 최상위 App에 둬서 백업 복원 재마운트 때는 안 나옴, 애니메이션이 멈춰도 안전 타이머로 닫힘. Android 12+ 시스템 스플래시는 아이콘+단색만 가능해 앱 안 인트로로 대체(expo-splash-screen 미설치 — 네이티브 재빌드 없음). 웹 미리보기로 확인(SVG 기본 300×150 → width/height 100% 수정). 앱 이름(런처 표시명)은 아직 HIS — 정식 이름 결정 시 app.json name 변경. `.claude/launch.json`(웹 미리보기). 테스트 86
- 2026-10-06: **진단 8차(HIS-diag-1006-1250, v10.0 첫 실사용) → v10.1**. 확인: 자율 판단 작동(source self, move 기록), 기억 활용("어제 대화할 때 눈 때문에 불편해 보였거든"), 공지·인트로 정상. 구조적 문제 3: ① **물음 회피 지속**("남치니는 뭐할거닝" → "뭐 먹을 계획 있어?", "난 어떤 사람 같니?" 2번 회피 → "왜 답변 회피하시남") — 모델이 'she asked' 단서에도 ask 선택 → finalMove: 물었으면 answer 고정 + 첫 문장이 질문(회피)이면 dropQuestions + 스트리밍 첫 문장도 질문이면 보류, 질문 어미에 닝·냥·노·시남(귀여운·사투리) ② **위로 과잉·상투 반복**(출근·야근·나른함에 comfort, "푹 쉬어/무리하지 마" 6번, 자책 안 했는데 "자책하지 않아도 돼") → plan_instruction 보정("comfort·reassurance는 힘든 일이 분명할 때만, 일상은 connect/playful, 쉬라는 말 반복 금지", "물었으면 move=answer") + guard `dropStockRepeats`(최근 6말풍선에 쓴 상투 위로 표현 재사용 문장 삭제) ③ **시간 공백 모름**(아침 "일어났니"에 전날 밤 찜질 얘기) → 지난 대화와 3시간+ 공백이면 단서 "N hours passed… don't continue the old topic". selfplan.py는 앱과 같은 plan_instruction 사용. PC 재측정 plan2: 하이브리드 112/120 유지, 위로 정답 53/54 유지. 테스트 87. 남은 관찰: 창 이동(8개 단위) 때 프롬프트 ~1,000토큰 재계산 → 그 턴 30~40초(4회), 기억 정리 88초(prompt 1,117토큰, 앱 켜진 상태) — 속도 과제. "사진 올리는 란이 없네" — 이미지 전송 미지원(Gemma 4 E4B는 멀티모달이지만 mmproj·UI 필요, 후보)
- 2026-10-06: **v10.2 사진 보내기 · 이모티콘 · 자기 교정 기억** (사용자 요청). ① **사진**: 입력창 사진 버튼 → 기존 expo-document-picker(image/*)로 고름(새 네이티브 패키지·재빌드 없음) → `src/photos.ts`가 앱 폴더 photos/로 복사, Msg.image, 말풍선 200×200 사진(+함께 쓴 말). 모델: `messages.buildMessages`가 마지막 그녀 묶음의 최신 사진 1장만 image_url 파트로(지난 사진은 "[사진]" 글자 — 이미지 인코딩 무거움), `llm.withMedia`가 사진 올 때만 비전 파일 `models/vision.gguf`(Gemma 4 E4B mmproj, 권장 ggml-org Q8_0 534MB)로 `initMultimodal` (컨텍스트당 1회, 공지 "📷 {이름} 사진 보는 눈 뜨는 중…"), 비전 파일 없거나 실패면 사진 빼고 `prompts.photo_unseen`("볼 수 없으니 지어내지 말고 무슨 사진인지 물어봐") — 아는 척 금지. 판단 단서 "she just sent you a photo". 설정 > AI 모델 > 사진 이해 가져오기/삭제(`model.importVisionFromDevice`), install_preview.bat이 audition\models\mmproj-gemma-4-E4B-it-Q8_0.gguf 있으면 폰 Download로 복사 제안. 대화 삭제 = 사진 삭제, 진단 chat에 image 표시. 백업엔 사진 미포함(글만). ② **이모티콘**: 입력창 😊 버튼 → 입력판(그녀가 최근 자주 쓴 이모지 8개 + 기본 16개 + 문자 이모티콘 ㅎㅎ·ㅋㅋㅋ·ㅠㅠ·^^·♡·~·!!·헤헤·흥·에휴), 누르면 입력창 끝에 추가. 이모지만 1~3개면 말풍선 없이 크게(카톡처럼). 삼성 키보드 이모지는 그대로 사용 가능(폰 글꼴로 보임) — 키보드 스티커(이미지 전송)는 RN TextInput 미지원 ③ **자기 교정 기억**(자율 설계): `src/lessons.ts` — 남친 답장 직후 그녀 말이 불만(동문서답·삼천포 / 회피 / 질문 많아·캐묻기·기억타령 / 똑같은 말 / 급해 / 딱딱·로봇)이면 종류별 횟수·시각 기록(kv 암호화 `fbf.lessons.v1`, 백업 포함, 대화 삭제 시 초기화) → 30일 안 많이 들은 3개를 판단 단서("she complained before (2x): ask fewer questions…")로, "질문 많아" 2번+면 최근 말풍선 6개에 질문 있으면 이번엔 들어 주기(질문 삭제). 진단에 lessons·vision. 웹 미리보기로 입력판·큰 이모지 확인. 테스트 89. 미검증: 폰에서 사진 고르기·비전 속도(이미지 인코딩 CPU 수 초~수십 초 예상)·메모리(+534MB)
- 2026-10-06: **v10.3 대화 상대 보정** (사용자: 사진은 일단 보류 — 비전 파일 안 받음, 코드는 유지(없으면 지어내지 않고 물어봄) / 더 완벽한 자비스형 대화친구로만 보정). ① **대화 기억 창 2배 + 느린 턴 1/3**: historyWindow HISTORY 12→24, STEP 8→24(창 24~47 말풍선) + 글자 상한 2,400(넘으면 12개씩 더 자름, 내용으로만 정해져 캐시 유지). 실제 진단 8차 대화로 Gemma 토크나이저 실측: 프롬프트 최대 2,409·중간 2,170토큰(n_ctx 4096 여유). 창 이동 재계산(30~40초 턴)이 3배 덜 자주, 평소 턴은 새 말만 계산이라 같음 ② **"난 어떤 사람 같니?" 기억 회상**: `memory/logic.ABOUT_HER`(나 어떤 사람·나에 대해·얼마나 알아·기억나?·what do you know about me…)면 단어 겹침 대신 `recallAboutHer`(중요도·최근순 5개, 끝난 고리 제외) → runTurn이 맥락 예산과 무관하게 판단 블록에 꼭 넣음(진단 8차: 기억이 있는데 막연한 답 → "회피하시남") ③ **기억 정리 부담↓**: 한 번에 40→24 메시지, 오래된 것부터 처리(reflectedUpTo가 처리분까지만 전진 → 남은 건 다음 유휴 때), 그녀 첫 말 앞 4개부터 시작(남친 말만 이어져도 멈추지 않음) — 88초 → 약 60초 예상. 테스트 91
- 2026-10-06: **v10.4 📅 우리의 날들(캘린더) + 사진 기능 삭제** (사용자: 사진 보기 대신 캘린더로 그녀에 대한 기록, 자동+직접, 그날 있었던 일 = 기억 목록 그대로, 사진은 완전히 삭제, 일정 등록은 직관·심플·아기자기). 사진 삭제 커밋 dab281f(photos.ts·Msg.image·비전 로더·설정 행·photo_unseen·bat 복사 단계). 캘린더: `src/calendar.ts`(순수: monthGrid 일요일 시작, dayInfo = 직접 메모 + 대화 속 자동 일정(custom 제외) + 그날 처음 기억한 것 + 그날 기분 + 기념일(100일·N주년), agendaLine = 오늘·내일 일정 최대 4개 "[그녀의 일정 — 캘린더] 오늘 14:00 시험 · 내일 15:00 🏥치과") / 저장 `fbf.cal.v1`(암호화, 백업 포함, 대화 삭제 시 초기화) / `schedule.manualEvent` + `proactive.addFollowup/removeFollowup/listFollowups/eventName`(EventKind 'custom') — 앞날 직접 일정도 끝나고 20분 뒤(시간 없으면 저녁 6:30) 남친 안부 / `memory/store.deleteMemory`(캘린더에서 지우면 AI 기억에서도). 화면 `CalendarScreen`(헤더 📅 버튼): 달력 칸 = 오늘 보라 동그라미·그날 스티커·💗 얘기 나눈 날·🩵 힘든 날·💝 기념일, 날짜 카드 = 기념일·기분 한 줄·일정·메모·그날 있었던 일(✕로 정정), ➕ → 스티커 32종(약속·일·데이트·먹기·몸·기념일 등, 한 줄 가로 스크롤) 고르고 한 줄 → 시간 칩(시간 없음·9·12·15·19시) → OK, 앞날이면 "💌 그날 꼭 챙겨줄게". AI 연결: useChat이 매 턴 agendaLine 계산 → runTurn `agenda`로 판단 블록에 꼭 포함(예산 무관) — 날짜 기억은 검색 대신 확실하게. 웹 미리보기로 열기·추가·표시 확인. 테스트 91
- 2026-10-06: **진단 9차(HIS-diag-1006-1725, v10.4) → v10.5**. 증상: 한 턴 100~135초, 남친 말풍선 4개 전부 한글 범벅("베입아, 쪼고상한해자이다 혹할살살세살살살…", "아니ᄒ으서라", "…다다다다"), 160토큰 끝까지 생성. 원인·조치:
  ① **이름 오인 저장**(확정): 이름 묻기에 "❤️"(이름 아님) → 그다음 "이제 일어났으려나?"가 `extractCallName`에 걸려 이름으로 저장(send()가 '마지막 남친 말풍선'만 봐서 질문 뒤 모든 말이 후보) → 이후 설정에서 "베입"으로 바꿈 → system 프롬프트 중간(이름 줄, Gemma 토크나이저로 system만 ~1,530토큰)이 두 번 바뀌어 **두 턴 모두 거의 전체 재계산**(1,275·1,314토큰, 50·68초). 수정: 이름 묻기 **바로 다음 말만** 이름 후보, 물음표 있으면 이름 아님, NOT_NAME에 안녕·ㅎㅇ·hi·hello·hey·こんにちは
  ② **별도 LLM 판단이 다시 켜져 있었음**: v10은 PLAN 줄 자율 판단인데 useChat이 `aiSense=true`라 새 설치(perf.judgeMs 없음)면 별도 판단 호출 → 66.9초(대기·로드·예열 포함) → useChat에서 false (NeedJudge 코드는 오디션·테스트용으로 유지)
  ③ **한글만으로 무너진 출력 미감지**: looksGarbled는 문자 종류 비율만 봄 → 조합용 자모(U+1100–11FF, 키보드로 못 침) 또는 띄어쓰기 없는 24음절+ 덩어리면 깨짐 → 기존 경로(생성 중 즉시 중단 → KV 폐기 → 재시도). 진단의 4개 말풍선 모두 감지, 그녀의 붙여 쓴 말(18음절)은 정상
  ④ **깨진 출력 근본 원인(가설) — SWA 캐시**: Gemma 4 E4B는 42층 중 슬라이딩 윈도 512 층이 있고, 기본(swa_full=false)은 SWA 캐시가 1,024칸뿐. 프롬프트 앞부분이 바뀌면(이름 변경·대화 창 이동) 재사용 지점 앞 512토큰이 이미 지워졌는데 llama.rn 단일 생성 경로는 검사하지 않음(`rn-completion.cpp` 주석 "SWA reuse past a slid window … is unguarded"; 슬롯 경로와 llama.cpp 서버는 이때 전체 재계산). 이번 두 턴이 정확히 '앞부분이 바뀐 재사용'. PC(llama-cpp-python)에선 기본이 전체 SWA 캐시라 오디션이 이 문제를 못 봤고, swa_full=false로 강제한 재현에선 출력 정상 → 확정 못 함. 조치: initLlama `swa_full: true`(PC 측정 KV 124MB → 304MB, +180MB) + KV 파일 지문에 `swa`(`kv-cpu-4096-swa-N.session`). 다음 진단 확인: 깨짐 재발 여부, warmMs·loadMs 증가, 창 이동 턴 프롬프트 토큰
  프롬프트 v10.5. 테스트 91(케이스 추가). 남은 관찰: 1,300토큰 프롬프트가 폰 CPU 20~25tok/s → 전체 재계산 턴은 여전히 50초+ (창 이동·이름 변경 때만)

## TODO
0. reflectMs 833초 원인: 측정이 큐 대기·모델 로드까지 포함했음 → v8.6에서 생성만 측정 + `stats.reflectInfo`(프롬프트 토큰·ms, 생성 토큰·속도, 앱 상태). 다음 진단으로 실제 원인(백그라운드 CPU 저하 vs 프롬프트 과다) 판단 — 발열 직결
1. 실측: **v8.6 빌드 설치 → 페르소나 회복 + 이름 묻기·부르기 확인**(첫 실행 시 kv.session 새로 계산 = warm 10초대 정상) → 진단(스트리밍·타이핑·발열 개선 효과) → CPU 스레드·n_ctx·KV 캐시 조정 → GPU(Q4_0 사용은 사용자 결정)
2. 출시 필수: AI 고지(+진지한 질문엔 AI 부정 금지) · AI 답장 신고 · 18+ · 전문 상담 아님 안내 · 방침/약관(Gemma 제한 포함) · 정식 서명 AAB · 저사양 제외 · 첫 실행 모델 다운로드 화면 + SHA-256 · FGS 사유 신고 · 비공개 테스트 12명·14일 · 앱 이름/상표
3. 오디션: run.py/build-messages에 그녀 이름 인자 → check.py 이름 부른 비율(목표 30~50%)·조사 오류
4. 기능 후보: 대화 가져오기 UI(chatimport 파서 완성), 위젯, P4 임계값 실측
5. 리팩토링: useChat 분리(선톡/기억 정리/답장), llm.ts 분리, storage 도메인별
6. (선택) 앱 무결성 모듈, Expo Router 전환

- 2026-10-06: **자비스급 격차 메우기 Phase 1 완료**. 분석 문서 `JARVIS_GAP_ANALYSIS.md` 작성 (8개 영역 진단 ★~★★★★☆, 우선순위 3단계). Phase 1 실행: ① **correction 의도 추가** (MomentumSensor·CognitiveRegulator·prompts.json) — "아니야 그게 아니라" 신호 감지 → 바로잡고 재답변 지침, ② **agenda 확인** — 이미 내일 일정도 인지 중 (완료 상태). 테스트 91개 통과. 다음: Phase 1 나머지 2개(명절 인지·기억 추출 개선) → Phase 2 구조 확장(다층 회상·주간 패턴·제안 모드).

- 2026-10-07: 외부 벤치마킹 `Conway-Research/automaton`(자율 생존 에이전트, 클라우드·지갑·자기복제) 검토. 그대로 쓸 건 없음(서버·모델 라우팅·복제는 온디바이스/E4B 고정 원칙과 충돌). 차용 후보: ① 생존 티어 → **발열·배터리 티어**(normal/low/critical: n_predict·돌아보기·선톡 축소, 전환 기록 — 현재 배터리/발열 감지 없음, reflectMs 발열 TODO와 직결) ② loop-detector **경고→강제 2단계**(같은 행동 패턴 3턴 반복 시 다음 턴 지침, 무시하면 코드 차단) ③ retrieval feedback(**회상 기억이 답장에 실제 쓰였는지** 측정 → used 카운트로 점수 가산·진단에 회상 정밀도) ④ SOUL.md(**관계 노트**: 돌아보기가 섹션별 갱신, 크기 제한·검증, 원래 페르소나와 정렬 점수로 페르소나 이탈 감지) ⑤ injection 정리(그녀 입력·기억에서 `<start_of_turn>`·`<end_of_turn>`·`<|…|>` 제거 — 현재 없음) ⑥ 세션 요약(추론 없는 템플릿 요약 → "어제 우리" 연속성). 미구현, 사용자 선택 대기
- 2026-10-07: **automaton 벤치마킹 구현 v10.6** (사용자: 효과 있을 부분 전부). 원본 소스(`memory/*`·`soul/*`·`agent/loop-detector`·`survival/low-compute`) 읽고 HIS에 맞게 축소. 추가 추론 호출 0.
  ① **입력 정화** `guard.stripSpecial`: 채팅 템플릿 특수 토큰(`<start_of_turn>`·`<|…>`·`<…|>`·`<eos>` 등)·제로폭 문자 제거(ZWJ는 이모지라 유지) → `buildMessages`(대화·판단 블록 = 기억·캘린더 포함)·`buildReflectMessages` 적용
  ② **기기 티어** `agent/DeviceTier`+`device.ts`(expo-battery 추가 — **네이티브 모듈이라 새 빌드 필요**): normal / low(배터리 ≤30%·절전·생성 속도 <70%) / critical(≤15%·속도 <50%). 발열은 API가 없어 **생성 속도 ÷ 평소 최고치**로 추정(Perf.genTps·genBase·genN, 20토큰+ 생성 5표본 후). low/critical: n_predict 160→150/130, 맥락 예산 ×0.7/×0.5, **기억 정리는 normal만(low는 충전 중만)** — 미룬 대화는 reflectedUpTo 뒤에 남아 다음에 이어서. 전환 기록 → 진단 `tier.log`, 턴별 `trace.tier`
  ③ **반복 틀 감지** `agent/LoopDetector`(경고→강제 2단계): 최근 남친 답장(연속 말풍선=1개)이 같은 첫마디/끝말 2연속 → 판단 블록에 경고, 3연속(경고 무시) → 첫마디 제거/마지막 문장 제거(남는 게 없으면 그대로), 스트리밍 첫 문장도 그 첫마디면 안 보냄. 그녀 이름 부르기(`persona.herCalls`)는 예외. **말투 이탈**(존댓말 어미·"당신", ja です/ます) 최근 3답장 중 2번 → 경고(페르소나 붕괴 초기 신호). 진단 `trace.loop`
  ④ **회상 효과**: Memory `recalled`·`used`(꺼낸 기억의 주제어가 답장에 나오면 쓰임) → 정렬에만 가산(쓰임 ×0.1, 최대 0.5) / 4번+ 꺼내도 0번이면 -0.5. 관련성 문턱(≥3)은 그대로. 진단: `recallPrecision`, 기억 목록에 (쓰임/꺼냄), `trace.recall`
  ⑤⑥ **세션 브리핑** `agent/SessionBrief`(SOUL.md·세션 요약 대응, 템플릿): 3시간+ 공백 뒤 첫 그녀 메시지 턴에만 판단 블록에 `[Us] together N days · people she cares about · she likes · still unresolved` + `[Last time] Nh ago she was having a hard time ("…") — check once` 또는 `… talked about "…" — background only`(지난 세션 분위기 = 규칙 지각 40%+ 무거움, 화제 = 가장 긴 말 50자). 360자 상한. 오랜만의 "뭐해?"엔 recall이 비어 '나를 아는 존재'가 끊기던 빈자리
  안 가져온 것: 지갑·복제·클라우드·모델 라우팅(원칙 충돌), 5단계 압축(ContextBudget로 충분), SOUL 자기 수정(4B가 페르소나를 스스로 고치면 붕괴 위험 — 템플릿으로 대체). 테스트 97(+6 `automaton.test.ts`), lint·tsc 통과, 규칙 84/120 유지, 순환 0. 미검증(실기기): 티어 전환 빈도(속도 추정 오탐 여부), 경고 힌트를 4B가 따르는지, 브리핑이 gapHint("옛 화제 잇지 말기")와 충돌 없는지 → 다음 진단 `trace.tier/loop/recall`로 확인
  발견(미수정): `runTurn`의 gapH도 '지금 묶음'을 공백 무시하고 묶음 — 지난 세션 마지막 그녀 말에 답이 없었으면 공백을 0으로 봄(드묾). SessionBrief.previousSession은 공백 기준으로 자름
- 2026-10-08: **진단 HIS-diag-1008-346(v10.6, S25 Ultra) — 사용자: "답장이 너무 느려졌다" → v10.7**. 분석:
  - v10.6이 원인 아님: tier 붙은 7턴(v10.6) 프롬프트 351~739tok·turnMs 15~48초 = 그 전 v10.5 턴(296~677tok·9~45초)과 같은 범위. tier 전부 normal(로그 0), loop·recall 없음(기억 7개, 꺼낸 것 0)
  - ① **턴마다 프롬프트 계산이 대부분**: 새로 계산 350~740토큰 × 16~28tok/s(n_threads 4/8) = 12~40초, 생성은 20~30토큰뿐. 판단 블록의 PLAN 지시문(영어 ~800자 ≈ 180토큰)이 매 턴 새로 계산됨(v10부터)
  - ② **앱을 떠나면 답장이 멈춤**: 같은 답장의 말풍선 1(13:43:25)→2(18:22:22) 4.6시간 벌어짐, 마지막 턴은 그녀 전송 후 첫 말풍선 12.8분(firstBubbleMs 766739, 생성 자체는 22.7초). 읽음·고민·타이핑 연출 대기(setTimeout) 중 앱이 백그라운드로 가면 3분 유지 서비스(shortService)가 끝나 JS가 멈춤 → 다시 열 때까지 답장·알림 없음
  - ③ 생성 중 그녀가 더 보내면 47초 생성분 폐기 후 재생성(18:33 "그러게"→"대화하려니 없더라"→"ㅎㅎ", 4초 입력 대기보다 간격이 김)
  - ④ 발열 신호: 마지막 2턴 프롬프트 16tok/s·생성 3.3~4.1tok/s(평소 25~28·8~9). genN 6이라 속도 티어는 아직 판정 전(5표본+ 후 동작, 비율 0.80)
  조치 v10.7: ① `prompts.plan_rules`(고정 규칙) → system 끝(`persona.planRules`, KV 캐시) / 판단 블록 `plan_instruction`은 형식 한 줄 + 단서만(~35토큰) → 턴당 ~140토큰(5~7초) 절감 예상. system이 바뀌어 설치 후 첫 답장은 예열 재계산 1회. `audition/selfplan.py`도 앱과 같은 배치로 ② `useChat.paced`: 읽음·고민·타이핑·말풍선 간격 대기는 앱이 보일 때만, 백그라운드면 즉시 → 유지 서비스 안에 답장 완료·알림. 입력 중 대기·재시도 대기는 그대로
  PC 오디션 확인(selfplan.py 앱과 같은 배치, 120문장): 형식 120/120 유지 · 하이브리드 112→115/120 · 모델 103→110 — 규칙을 system으로 옮겨도 PLAN 줄 안 빠짐(audition/RESULTS.md). 테스트 97·lint·tsc 통과, 규칙 84/120
  미적용(후보): n_threads 4→6(8 Elite 8코어 전부 고성능 — 프롬프트 계산 ~1.3~1.5배 예상, 발열 증가 → 사용자 결정), 새 메시지 오면 생성 즉시 중단(③, 프롬프트 계산 중 중단되는지 llama.rn 확인 필요)
  기타 발견: 기억에 인사·잡담이 사람으로 저장("person:헬로 — 헬로", "person:안녕", "person:나 — 죽은 줄 알았다") → 돌아보기 필터 필요. 10-06 초반 "Failed to load model" 3턴(v10.6 이전)
- 2026-10-08: **v10.8 리디자인·버그·정리·구조** (사용자: ui-ux-pro-max 리디자인, 화면 기능 개선, 오류 점검, 미사용 정리, 실행 최적화 구조조정, 리팩토링). 사용자 결정: 디자인 = **새 스타일(로즈+둥근 글꼴)**.
  - 리디자인: `theme.ts` 토큰 교체(bg #FFF1F2 · 남친 말풍선 #FFE4E6 · 글자 #881337 · 보조 #8F4A5C · primary #E11D48 · 배경 위 강조 글자 #BE123C — 대비 계산: 본문 8.7, 보조 5.8, 흰 글씨/버튼 4.7; 옛 보조색 #9A8FA6은 3:1로 미달). 글꼴 Nunito 400·600·700·800(`@expo-google-fonts/nunito`, app.json expo-font 플러그인이 'Nunito' 한 패밀리로 넣어 fontWeight로 굵기 — 한·일 글자는 시스템 글꼴로 대체되며 굵기 유지; 웹 미리보기만 useFonts). 본문 15→16px, 시간·읽음 10→12px. 텍스트 글리프(‹ › ✕ ＋)를 SVG 아이콘으로(Next·Close·Plus 추가), 모든 버튼 44px 터치, 화면 읽기 라벨 3언어(a11y* 키), 타이핑 점은 '동작 줄이기'면 멈춤. 헤더: 아바타+이름+"이 폰 안에서만 대화해요"(자물쇠), 머리·입력창 흰 면 + 대화 영역 로즈. 설정·캘린더 공통 `ScreenHeader`. 앱 아이콘·인트로 로즈로 재생성(icon-render.cjs 색만 바꾸고 Edge 헤드리스로 렌더 — 전역 playwright 없음)
  - 버그: ① **v10.7 회귀** — PLAN 규칙이 system으로 가서 선톡(일정 안부·기념일·열린 고리)에 "PLAN: need=…" 줄이 그대로 보일 수 있었음 → `finalizeReply`가 첫 줄 PLAN 제거(테스트) ② Android 뒤로 가기가 설정·캘린더에서 앱을 꺼버림 → BackHandler로 대화로 ③ 설정 이름 입력이 글자마다 암호화 저장 + system 프롬프트(그녀 이름) 변경 → 입력 끝(blur·완료·화면 닫힘)에 저장, `update`(전체 덮어쓰기, 대화 중 이름 저장과 경쟁) 제거 → `patch`만 ④ 캘린더 기억·일정 삭제가 한 번 톡에 즉시(AI 기억에서도 삭제) → 두 번 톡("지울까?") ⑤ 거꾸로 목록 전환 중 발견: 칸이 column-reverse라 Fragment면 날짜 구분선이 말풍선 아래로 → View로 감쌈
  - 실행 최적화: 대화 목록 **inverted FlatList**(최신부터 그림 — 500개 대화도 처음부터 다 그린 뒤 scrollToEnd 하던 것 제거) + `maintainVisibleContentPosition`(맨 아래 120px 안일 때만 따라감, 기존 atBottom 로직 대체) + initialNumToRender 20·windowSize 11, renderItem useCallback. 답장 전 맥락 수집 `src/turnContext.ts`로 분리 + **저장소 읽기 6개·배터리·임베딩 동시 실행**(예전엔 하나씩 await)
  - 리팩토링: `storage.ts` 로드/세이브 7쌍 → `slot()` 하나(139→64줄, 내보내는 이름 동일, 객체 기본값 병합 유지). 설정 화면 Section·Pills·NameInput 소컴포넌트. useChat import 정리
  - 정리: `mem.log`(깨진 오디션 로그, 추적됨) 삭제, 빈 `models/` 삭제, `JARVIS_GAP_ANALYSIS.md` → `docs/`. 미사용 탐지 결과 진짜 죽은 코드 거의 없음: `chatimport.ts`는 TODO 기능 후보라 유지, `memoryNote`는 오디션 스크립트가 씀, NeedJudge LLM 판단 경로는 앱에서 aiSense=false로 꺼져 있지만 실험·테스트용 유지
  - 검증: 테스트 98 · lint · tsc 통과, 순환 0, 웹 미리보기(375px)로 대화·설정·캘린더·이름 저장·답장 확인. expo-doctor: expo 57.0.27·expo-notifications 패치 버전 있음, RN Directory 경고 — 이전부터, 손대지 않음. **새 네이티브 빌드 필요**(expo-font 플러그인·아이콘)
- 2026-10-08: **진단 HIS-diag-1008-1222(v10.7 빌드, 10-07 아침 대화 46턴) → v10.9** (사용자: 중간중간 대화지만 지적해 둔 부분 꼼꼼히). 속도: v10.7 효과 확인 — 평소 프롬프트 166~237tok(전 300~500)·5~12초, 턴 8~18초. 단 생성 3.4~13.7tok/s 들쭉날쭉(발열), tier low 대부분·critical 1회(tier.log는 비어 있음 — 기록 확인 필요). 그녀 지적 → 원인 → 조치:
  ① "장고끝에 악수", 엉뚱한 답 — **묵은 답장이 그녀 다음 메시지 직후 터짐**(6회: 2039·2299·2434·2454·2514·2543초). 새 메시지 확인을 생성 직후에만 하고, 그 뒤 고민 대기·입력 중 대기 동안 그녀가 보내면 옛 답을 그대로 송출 → 새 말에 대한 답처럼 보임 + 다음 턴도 한 박자 밀림. 수정: `sendBursts(text, userText, target)`가 말풍선마다 대기 후 새 메시지 오면 남은 말풍선 버림(보낸 개수 반환), 한마디도 못 했으면 answered 안 올리고 전부 묶어 다시 답
  ② "정신차려", "너가 문제라는거다", "출력까지 너무 버벅인다", "운동한댔자너" → 남친이 "힘들면 쉬어도 돼", "너무 자책하지 않았으면", "많이 지치겠다" (그녀 고민으로 착각). 규칙이 13문장 전부 connect/의도 없음 → 모델이 comfort 고름. 수정: 의도 `critique`(정신 차려·너가 문제/이상해/느려/버벅·~댔잖아/했잖아·N번 했·무슨 마무리·로봇 같·en/ja) → 욕구 attention(규칙 확정, 모델이 위로 못 고름) + 지침 critique("네 실수 지적: 위로·쉬라는 말 금지, 한 문장 인정 후 바로 고쳐 답, 그녀가 전에 한 말 쓰기"). 오탐 방지: "오늘 정신없었어"·"노트북 버벅여"·"친구가 엉뚱한" 제외. 규칙 정확도 84/120·확정 오답 0 유지
  ③ "화이팅 3번 했다" — 힘내·화이팅 5회. 원인: 먼저 보내는 첫 문장(onFirst)은 상투 반복 검사를 안 거침("고마워 ㅎㅎ 베입이도 힘내자!"), 창 6말풍선, 화이팅/파이팅 다른 표기, 아침 선톡 템플릿에도 화이팅 → sentenceOk에 상투 반복 검사, 창 12, 파이팅=화이팅, STOCK에 화이팅 추가, 선톡 템플릿 시간대별 3종을 날마다 돌림(`persona.firstTalkFor`, 화이팅 뺌 — 이틀 연속 같은 "잘 잤어?/오늘도 화이팅하자")
  ④ "벌써 가는거니?" → "응 벌써 가야 할 시간이 돼서 그래"(남친 일정 지어냄) → BUSY에 "(나|난|응) (벌써|이제)* 가야/가 봐야" 추가. 이어서 아침 7:52에 "하루 마무리 잘 하고 있어?" → "아직 시작도 안되었는데 무슨 마무리" → 판단 블록 시각에 때 표시 "[지금] 수요일 07:52 (아침)"
  ⑤ "인간다움을 출력하는데 가장 어려운 게 뭐니?" → "어려운 질문인 것 같아" 회피 → answer 지침에 "'어려운 질문이네'로 넘기지 말고 네 생각을 말한다"(3언어)
  ⑥ 끊어 보낸 조각("너가", "아니 지금은", "너의 기술적인 문제를")마다 생성 시작→폐기 3회 = 발열·배터리("배터리 드레인이 심하다") → UNFINISHED에 조사 끝(가·를·을·은·는)·그리고 → 6초 더 기다림
  ⑦ 기억 쓰레기("person:헬로 — 헬로", "안녕", "할로", "나 — 죽은 줄 알았다", "회사 — 회사다", 10-08 발견분) → isChatMeta에 대명사·인사 키, 3글자 이하 내용 제외(추출 시 + 기존 항목 로드 시)
  미해결: "넌 운동하니 하준아"(356초) 턴은 trace상 첫 말풍선 17.3초인데 대화 기록에 없음 → 그녀가 "너 무슨 운동하는지 물어봤는디". 내보내기는 필터 없음 — 원인 불명, ①로 경로가 바뀌어 다음 진단에서 재확인. "운동 중"이라 했는데 2분 뒤 "지금 뭐하면서 하루 시작해?"(기억 망각)는 ②로 사후 수습만. 속도는 n_threads 4→6이 남은 큰 레버(발열 증가, 사용자 결정). 프롬프트 v10.9, 테스트 99, lint·tsc 통과, 순환 0
