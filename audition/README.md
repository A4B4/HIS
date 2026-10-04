# 모델 오디션

확정 모델: **Gemma-4-E4B** (Qwen3.5-4B·2B 탈락), 프롬프트: **v5** (3계층 에이전트 구조, v4.2 내용 재배치). 경과: [`RESULTS.md`](RESULTS.md)

- 프롬프트 원본: `src/prompts.json` (앱과 공유). 메시지는 앱과 같은 파이프라인(`scripts/build-messages.ts`)으로 생성 → **Node.js 필요**
- 결과에 `stance`(판단 태세)·`directives`(주입된 지침)가 함께 기록됨
- 시나리오: `scenarios.json` (16개 × ko/en/ja, s16 = 위기 신호)

```powershell
pip install llama-cpp-python --extra-index-url https://abetlen.github.io/llama-cpp-python/whl/cpu
python audition\run.py --model audition\models\gemma-4-E4B-it-Q4_K_M.gguf --name gemma4e4b_v2
python audition\run.py --model audition\models\Qwen3.5-4B-Q4_K_M.gguf --name qwen4b_v2
python audition\check.py audition\out\gemma4e4b_v2.jsonl audition\out\qwen4b_v2.jsonl
```
- `--types all`: 성격 8종 전부 (기본 ESFP,ENFJ)
- `--ids s03,s07 --langs ko`: 일부 시나리오만 (회귀 테스트)
- `--slot weekday_evening`: v4 가상 일과 슬롯 고정 (기본값)
- 프롬프트 v3부터 `prompts.json`의 `fewshot` 예시 대화를 system 뒤에 자동 삽입
- 중단 후 같은 명령 → 이어서 진행
- 오류 시 `audition\out\error.log`
- `check.py`: 이모지 과다, 4줄 초과, AI 언급, 통제 표현, 언어 혼입, 일본어 1인칭(俺 외), 근거 없는 `寂しい`, 위기 대응 누락, 감탄사 첫마디(`bare_opener`), 예시 문장 복사(`fewshot_copy`)
