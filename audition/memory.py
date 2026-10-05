"""기억 오디션: 대화 → 돌아보기(추출) → 이틀 뒤 메시지에 기억 반영 답장. 앱과 같은 코드(scripts/build-memory.ts).
사용: python audition/memory.py --model audition/models/gemma-4-E4B-it-Q4_K_M.gguf --name gemma_mem1 [--type ENFJ]
출력: audition/out/<name>.jsonl  (extracted, recalled, thread, reply, 체크 결과)
"""
import argparse, json, pathlib, subprocess, sys, time

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parent


def build(cases, phase):
    npx = "npx.cmd" if sys.platform == "win32" else "npx"
    r = subprocess.run([npx, "--yes", "tsx", "scripts/build-memory.ts", "--phase", phase],
                       input=json.dumps(cases, ensure_ascii=False).encode("utf-8"), capture_output=True, cwd=ROOT)
    if r.returncode != 0:
        raise RuntimeError("build-memory failed (git pull 뒤엔 npm install 먼저):\n" + r.stderr.decode("utf-8", "replace"))
    return {x["key"]: x for x in json.loads(r.stdout.decode("utf-8"))}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--type", default="ENFJ")
    ap.add_argument("--ctx", type=int, default=4096)
    ap.add_argument("--threads", type=int, default=4)
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    scen = json.loads((HERE / "memory_scenarios.json").read_text(encoding="utf-8"))
    cases = [{"key": s["id"], "lang": s["lang"], "type": a.type, "chat": s["chat"], "probe": s["probe"]} for s in scen]
    out = HERE / "out" / f"{a.name}.jsonl"
    print(f"결과 파일: {out.resolve()}  (돌아보기 8개 → 답장 8개 끝나면 생성, 약 5분)", flush=True)

    from llama_cpp import Llama
    llm = Llama(model_path=a.model, n_ctx=a.ctx, n_threads=a.threads, verbose=False)

    ref = build(cases, "reflect")
    for c in cases:
        b = ref[c["key"]]
        t0 = time.time()
        r = llm.create_chat_completion(messages=b["messages"], max_tokens=400, temperature=0.2,
                                       response_format={"type": "json_object", "schema": b["schema"]})
        c["extracted"] = r["choices"][0]["message"]["content"]
        c["reflect_ms"] = int((time.time() - t0) * 1000)
        print(c["key"], c["reflect_ms"], "ms", c["extracted"][:120].replace("\n", " "), flush=True)

    rep = build(cases, "reply")
    out.parent.mkdir(exist_ok=True)
    ok = {"extract": 0, "thread": 0, "recall": 0}
    with out.open("w", encoding="utf-8") as f:
        for s, c in zip(scen, cases):
            b = rep[c["key"]]
            r = llm.create_chat_completion(messages=b["messages"], max_tokens=300, temperature=0.7, top_p=0.9)
            reply = r["choices"][0]["message"]["content"].strip()
            keys = " ".join(m["key"] + " " + m["text"] for m in b["memories"]).lower()
            chk = {
                "extract": all(e.lower() in keys for e in s["expect"]),
                "thread": any(m["kind"] == "thread" for m in b["memories"]) == s["thread"],
                "recall": any(s["recall"].lower() in k.lower() for k in b["recalled"]),
            }
            for k, v in chk.items():
                ok[k] += v
            rec = {"id": s["id"], "lang": s["lang"], "model": a.name, "reflect_ms": c["reflect_ms"],
                   "memories": b["memories"], "recalled": b["recalled"], "thread_to_ask": b["thread"],
                   "probe": s["probe"], "reply": reply, "check": chk}
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
            print(s["id"], chk, reply[:70].replace("\n", " "), flush=True)
    n = len(scen)
    print(f"extract {ok['extract']}/{n} · thread {ok['thread']}/{n} · recall {ok['recall']}/{n}")
    print(f"저장됨: {out.resolve()}", flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        import traceback
        log = HERE / "out" / "memory_error.log"
        log.parent.mkdir(exist_ok=True)
        log.write_text(traceback.format_exc(), encoding="utf-8")
        print(traceback.format_exc(), flush=True)
        print(f"오류 저장: {log.resolve()}", flush=True)
        sys.exit(1)
