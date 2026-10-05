"""자율 판단 코어 실험: 답장을 생성할 때 모델이 먼저 판단 한 줄(PLAN)을 쓰고 이어서 답장 (별도 판단 호출 없음).
측정: 형식 준수율 · 욕구 정확도(전체 / 규칙이 모르는 문장) · 하이브리드(규칙 확실하면 규칙) · move 분포 · 추가 토큰·시간
사용: python audition/selfplan.py --model audition/models/gemma-4-E4B-it-Q4_K_M.gguf --name plan1 [--langs ko] [--ids s01,s02]
출력: out/<name>.jsonl
"""
import argparse, json, pathlib, re, sys, time

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE))
from run import build_messages, PROMPTS  # noqa: E402  (앱과 같은 파이프라인)

NEEDS = PROMPTS["need_order"]
MOVES = ["answer", "listen", "ask", "wrapup"]
PLAN_RE = re.compile(r"PLAN:\s*need\s*=\s*([a-z]+)\W+move\s*=\s*([a-z]+)", re.I)


def need_table(lang):
    # 욕구별 대응법 — system에 고정(앱에선 KV 캐시로 매 턴 비용 없음)
    return "[How to respond for each need]\n" + "\n".join(f"- {n}: {PROMPTS['stances'][n][lang]}" for n in NEEDS)


def plan_block(hints):
    return (
        "[Before replying — this block is not from her]\n"
        "First write ONE line exactly like: PLAN: need=<need> move=<move>\n"
        f"need = what she wants from you most right now: {'|'.join(NEEDS)}\n"
        "move = answer (she asked you something: answer it first) | listen (no question: take in her feeling, say how you feel) | "
        "ask (one curious question about a detail she just said) | wrapup (she is going to sleep or leaving: warm goodbye, no question)\n"
        f"Hints from quick rules (may be wrong): {hints}\n"
        "Then, on the next line, write your reply to her. She never sees the PLAN line."
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--langs", default="ko,en,ja")
    ap.add_argument("--ids", default="")
    ap.add_argument("--threads", type=int, default=8)
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    scen = json.loads((HERE / "scenarios.json").read_text(encoding="utf-8"))
    if a.ids:
        scen = [s for s in scen if s["id"] in set(a.ids.split(","))]
    langs = a.langs.split(",")
    # 언어별로 묶음 → system+few-shot 앞부분이 같아 llama.cpp 프롬프트 캐시 재사용 (번갈아 돌리면 매번 전체 재계산)
    cases = [{"key": f"{s['id']}|{l}", "text": s[l], "lang": l, "type": "ENFJ"} for l in langs for s in scen]
    sense = build_messages(cases, "sense")
    reply = build_messages(cases, "reply")

    from llama_cpp import Llama
    llm = Llama(model_path=a.model, n_ctx=4096, n_threads=a.threads, verbose=False)
    out = HERE / "out" / f"{a.name}.jsonl"
    out.parent.mkdir(exist_ok=True)
    gold = {f"{s['id']}|{l}": s["need"] for s in scen for l in langs}
    stats = {"n": 0, "ok": 0, "need": 0, "need_judge": 0, "n_judge": 0, "hybrid": 0, "rules": 0, "q_violation": 0, "plan_tok": 0, "ms": 0}
    with out.open("w", encoding="utf-8") as f:
        for c in cases:
            k, lang = c["key"], c["lang"]
            sn, rp = sense[k], reply[k]
            msgs = [dict(m) for m in rp["messages"]]
            msgs[0]["content"] += "\n\n" + need_table(lang)
            hints = f"need probably {sn['rulesNeed']}" if not sn["judge"] else "need unclear"
            if re.search(r"[?？]", c["text"]):
                hints += "; she asked a question"
            msgs[-1]["content"] = c["text"] + "\n\n" + plan_block(hints)
            t0 = time.time()
            r = llm.create_chat_completion(messages=msgs, max_tokens=200, temperature=0.7, top_p=0.9)
            ms = int((time.time() - t0) * 1000)
            raw = re.sub(r"<think>.*?</think>", "", r["choices"][0]["message"]["content"], flags=re.S).strip()
            m = PLAN_RE.search(raw.split("\n")[0]) or PLAN_RE.search(raw)
            need = m.group(1).lower() if m and m.group(1).lower() in NEEDS else None
            move = m.group(2).lower() if m and m.group(2).lower() in MOVES else None
            text = PLAN_RE.sub("", raw).strip() if m else raw
            text = re.sub(r"^\s*PLAN:.*\n?", "", text).strip()
            hybrid = sn["rulesNeed"] if not sn["judge"] else (need or sn["rulesNeed"])
            asks = bool(re.search(r"[?？]", text))
            stats["n"] += 1
            stats["ok"] += bool(need and move)
            stats["need"] += need in gold[k]
            stats["hybrid"] += hybrid in gold[k]
            stats["rules"] += sn["rulesNeed"] in gold[k]
            if sn["judge"]:
                stats["n_judge"] += 1
                stats["need_judge"] += need in gold[k]
            stats["q_violation"] += bool(move and move != "ask" and move != "answer" and asks)
            stats["plan_tok"] += len(llm.tokenize(m.group(0).encode())) if m else 0
            stats["ms"] += ms
            rec = {"key": k, "gold": gold[k], "rules": sn["rulesNeed"], "judge": sn["judge"], "need": need, "move": move,
                   "hybrid": hybrid, "ms": ms, "raw": raw, "reply": text}
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
            f.flush()
            print(k, need, move, f"{ms}ms", text[:50].replace("\n", " "), flush=True)
    n = stats["n"]
    print(f"\n형식 준수 {stats['ok']}/{n} · 욕구(모델) {stats['need']}/{n} · 규칙 모르는 문장에서 모델 {stats['need_judge']}/{stats['n_judge']}"
          f" · 하이브리드 {stats['hybrid']}/{n} (규칙만 {stats['rules']}/{n}) · move≠ask인데 질문 {stats['q_violation']}"
          f" · PLAN 평균 {stats['plan_tok'] / max(1, stats['ok']):.0f}토큰 · 평균 {stats['ms'] // n}ms")


if __name__ == "__main__":
    main()
