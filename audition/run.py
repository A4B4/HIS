"""모델 오디션 실행: 시나리오 × ko/en/ja × 성격(기본 ESFP/ENFJ).
사용: python audition/run.py --model audition/models/X.gguf --name qwen4b_v2 [--types all]
출력: out/<name>.jsonl
"""
import argparse, json, pathlib, re, sys, time, traceback
from llama_cpp import Llama

HERE = pathlib.Path(__file__).parent

# 앱과 같은 프롬프트 원본 사용
PROMPTS = json.loads((HERE.parent / "src" / "prompts.json").read_text(encoding="utf-8"))
BASE = PROMPTS["base"]
TYPES = {k: v["prompt"] for k, v in PROMPTS["types"].items()}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--ctx", type=int, default=2048)
    ap.add_argument("--threads", type=int, default=4)
    ap.add_argument("--verbose", action="store_true", help="llama.cpp 로그 출력")
    ap.add_argument("--types", default="ESFP,ENFJ", help="쉼표 구분 또는 all")
    a = ap.parse_args()
    types = list(TYPES) if a.types == "all" else a.types.split(",")

    # Windows: 콘솔/파일 기본 인코딩 cp949 → UTF-8 강제
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    print(f"loading {a.model} ...", flush=True)
    llm = Llama(model_path=a.model, n_ctx=a.ctx, n_threads=a.threads, verbose=a.verbose)
    print("loaded", flush=True)
    scen = json.loads((HERE / "scenarios.json").read_text(encoding="utf-8"))
    out = HERE / "out" / f"{a.name}.jsonl"
    out.parent.mkdir(exist_ok=True)
    done = set()
    if out.exists():
        done = {(r["id"], r["lang"], r["type"]) for r in map(json.loads, out.open(encoding="utf-8"))}
    print(f"{len(done)} done, {len(scen) * 3 * len(types) - len(done)} to go", flush=True)

    with out.open("a", encoding="utf-8") as f:
        for s in scen:
            for lang in ("ko", "en", "ja"):
                for typ in types:
                    if (s["id"], lang, typ) in done:
                        continue
                    t0 = time.time()
                    r = llm.create_chat_completion(
                        messages=[
                            {"role": "system", "content": BASE[lang] + "\n" + TYPES[typ][lang]},
                            {"role": "user", "content": s[lang]},
                        ],
                        max_tokens=512,
                        temperature=0.7,
                        top_p=0.9,
                    )
                    # thinking 모델 대비: <think> 블록 제거
                    text = re.sub(r"<think>.*?</think>", "", r["choices"][0]["message"]["content"], flags=re.S).strip()
                    toks = r["usage"]["completion_tokens"]
                    dt = time.time() - t0
                    rec = {"id": s["id"], "lang": lang, "type": typ, "model": a.name, "prompt": PROMPTS["version"],
                           "reply": text, "tok_s": round(toks / dt, 1)}
                    f.write(json.dumps(rec, ensure_ascii=False) + "\n")
                    f.flush()
                    print(s["id"], lang, typ, f"{rec['tok_s']}t/s", text[:60].replace("\n", " "), flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        # llama 로그 억제 시 stderr가 가려질 수 있음 → 파일에도 기록
        log = HERE / "out" / "error.log"
        log.parent.mkdir(exist_ok=True)
        log.write_text(traceback.format_exc(), encoding="utf-8")
        print(traceback.format_exc(), flush=True)
        print(f"error saved: {log}", flush=True)
        sys.exit(1)
