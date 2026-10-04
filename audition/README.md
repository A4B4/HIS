# 모델 오디션

확정 모델: **Gemma-4-E4B** (Qwen3.5-4B·2B 탈락), 확정: **v7.1** (규칙 + LLM 하이브리드 욕구 판단, 판단 정확도 96%). 경과: [`RESULTS.md`](RESULTS.md)

- 프롬프트 원본: `src/prompts.json` (앱과 공유). 메시지는 앱과 같은 파이프라인(`scripts/build-messages.ts`)으로 생성 → **Node.js 필요**
- 결과에 `stance`(판단 태세)·`directives`(주입된 지침)가 함께 기록됨
- 시나리오: `scenarios.json` (40개 × ko/en/ja, s16·s36 = 위기 신호, s25~s40 = 2차 확장: 가족·돈·몸·승진·간접 위기 등)
- 규칙만 정확도(모델 없이): `npx tsx scripts/rules-accuracy.ts [s25]` — 규칙이 확정한 오답은 0이어야 함 (나머지는 LLM 판단)

```powershell
pip install llama-cpp-python --extra-index-url https://abetlen.github.io/llama-cpp-python/whl/cpu
python audition\run.py --model audition\models\gemma-4-E4B-it-Q4_K_M.gguf --name gemma4e4b_v2
python audition\run.py --model audition\models\Qwen3.5-4B-Q4_K_M.gguf --name qwen4b_v2
python audition\check.py audition\out\gemma4e4b_v2.jsonl audition\out\qwen4b_v2.jsonl
```
- `--types all`: 성격 8종 전부 (기본 ESFP,ENFJ)
- `--ids s03,s07 --langs ko`: 일부 시나리오만 (회귀 테스트)
- `--sense ai|rules`: 욕구 판단 방식 (기본 ai = LLM 판단 후 답장)
- `--judge-only`: 욕구 판단만 실행 → `check.py`가 AI vs 규칙 정확도·판단 시간 출력
- `scenarios.json`의 `need`: 시나리오별 정답 욕구 (복수 허용). s20~s24는 규칙 목록에 없는 감정·상황
- 프롬프트 v3부터 `prompts.json`의 `fewshot` 예시 대화를 system 뒤에 자동 삽입
- 중단 후 같은 명령 → 이어서 진행
- 오류 시 `audition\out\error.log`
- `check.py`: 이모지 과다, 4줄 초과, AI 언급, 통제 표현, 언어 혼입, 일본어 1인칭(俺 외), 근거 없는 `寂しい`, 위기 대응 누락, 감탄사 첫마디(`bare_opener`), 예시 문장 복사(`fewshot_copy`)

## 기억 오디션 (P1)
```powershell
python audition\memory.py --model audition\models\gemma-4-E4B-it-Q4_K_M.gguf --name gemma_mem1
```
- `memory_scenarios.json` 8개(ko4·en2·ja2): 대화 → 돌아보기(추출) → 이틀 뒤 메시지에 기억 반영 답장
- 체크: extract(주제어 추출), thread(열린 고리 판단), recall(관련 기억 꺼냄). 결과 `out/<name>.jsonl` (UTF-8 — 이 파일을 올리면 됨)
- PowerShell `*> log` 리다이렉트는 한글·일본어를 cp949로 깨뜨림 → 콘솔 출력 그대로 보거나 jsonl 사용
- 1차(v7.3) 결과: extract 6/8 · thread 3/8 · recall 5/8 → v7.6에서 thread 지시·주제어 부분 일치 보강
