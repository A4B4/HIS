# 모델 오디션

후보: Qwen3.5-4B(추천) · Gemma-4-E4B · (Qwen3.5-2B: 품질 부족으로 탈락)

```bash
pip install llama-cpp-python
mkdir -p models   # Q4_K_M GGUF를 여기에 저장 (git 제외)
python run.py --model models/<qwen3.5-4b>.gguf --name qwen4b
python run.py --model models/<gemma-4-e4b>.gguf --name gemma4e4b
python blind.py make     # sheet.csv 생성(모델명 숨김)
# sheet.csv에 intent/fit/bf/lang 1~5점 기입
python blind.py score
```
- 중단 후 다시 실행하면 이어서 진행(out/*.jsonl 기준)
- tok_s = 이 머신 기준 생성 속도(실기기 속도 아님)
