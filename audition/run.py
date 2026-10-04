"""모델 오디션 실행: 시나리오 × ko/en/ja × 성격(기본 ESFP/ENFJ).
사용: python audition/run.py --model audition/models/X.gguf --name gemma_v7 [--types all] [--ids s01,s02] [--langs ko]
      [--sense ai|rules]  욕구 판단 방식 (기본 ai: LLM 판단, rules: 규칙만)
      [--judge-only]      욕구 판단만 실행 (답장 생성 없이 정확도·시간 측정)
출력: out/<name>.jsonl

LLM 입력 메시지는 앱과 같은 3계층 파이프라인(scripts/build-messages.ts)으로 만든다 → Node.js 필요.
"""
import argparse, json, pathlib, re, subprocess, sys, time, traceback

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parent
PROMPTS = json.loads((ROOT / "src" / "prompts.json").read_text(encoding="utf-8"))
TYPES = list(PROMPTS["types"])

# 가상 일과 슬롯 → 재현용 고정 시각 (2026-10-07 수요일 기준, 주말은 10-10 토요일)
SLOT_TIME = {
    "weekday_morning": "2026-10-07T08:00:00",
    "weekday_lunch": "2026-10-07T12:30:00",
    "weekday_afternoon": "2026-10-07T15:00:00",
    "weekday_evening": "2026-10-07T19:00:00",
    "night": "2026-10-07T21:30:00",
    "late_night": "2026-10-07T23:30:00",
    "weekend_day": "2026-10-10T14:00:00",
}


def build_messages(cases, slot, phase="reply"):
    """앱 파이프라인으로 메시지 생성 (sense: 욕구 판단용 / reply: 지각 → 판단 → 조립)."""
    npx = "npx.cmd" if sys.platform == "win32" else "npx"
    r = subprocess.run(
        [npx, "--yes", "tsx", "scripts/build-messages.ts", "--phase", phase, "--now", SLOT_TIME[slot]],
        input=json.dumps(cases, ensure_ascii=False).encode("utf-8"),
        capture_output=True, cwd=ROOT,
    )
    if r.returncode != 0:
        raise RuntimeError("build-messages failed:\n" + r.stderr.decode("utf-8", "replace"))
    return {x["key"]: x for x in json.loads(r.stdout.decode("utf-8"))}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--ctx", type=int, default=4096)
    ap.add_argument("--threads", type=int, default=4)
    ap.add_argument("--verbose", action="store_true", help="llama.cpp 로그 출력")
    ap.add_argument("--types", default="ESFP,ENFJ", help="쉼표 구분 또는 all")
    ap.add_argument("--ids", default="", help="시나리오 id 쉼표 구분 (회귀 테스트용, 비우면 전체)")
    ap.add_argument("--langs", default="ko,en,ja")
    ap.add_argument("--slot", default="weekday_evening", choices=list(SLOT_TIME), help="가상 일과 슬롯")
    ap.add_argument("--sense", default="ai", choices=["ai", "rules"], help="욕구 판단: ai(LLM) / rules(규칙)")
    ap.add_argument("--judge-only", action="store_true", help="욕구 판단만 (답장 생성 안 함)")
    a = ap.parse_args()
    types = TYPES if a.types == "all" else a.types.split(",")
    langs = a.langs.split(",")

    # Windows: 콘솔/파일 기본 인코딩 cp949 → UTF-8 강제
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    scen = json.loads((HERE / "scenarios.json").read_text(encoding="utf-8"))
    if a.ids:
        ids = set(a.ids.split(","))
        scen = [s for s in scen if s["id"] in ids]
    out = HERE / "out" / f"{a.name}.jsonl"
    out.parent.mkdir(exist_ok=True)
    done = set()
    if out.exists():
        done = {(r["id"], r["lang"], r["type"]) for r in map(json.loads, out.open(encoding="utf-8"))}
    todo = [(s, l, t) for s in scen for l in langs for t in types if (s["id"], l, t) not in done]
    print(f"{len(scen) * len(langs) * len(types) - len(todo)} done, {len(todo)} to go", flush=True)
    if not todo:
        return

    from llama_cpp import Llama
    print(f"loading {a.model} ...", flush=True)
    llm = Llama(model_path=a.model, n_ctx=a.ctx, n_threads=a.threads, verbose=a.verbose)
    print("loaded", flush=True)

    keys = [f"{s['id']}|{l}|{t}" for s, l, t in todo]
    base_cases = [{"key": k, "text": s[l], "lang": l, "type": t} for k, (s, l, t) in zip(keys, todo)]

    # 1단계(LLM): 욕구 판단 — 앱과 같은 메시지 + 판단 지시, JSON 스키마 강제
    judged = {}
    if a.sense == "ai" or a.judge_only:
        print("judging needs (LLM) ...", flush=True)
        sense_in = build_messages(base_cases, a.slot, "sense")
        for k in keys:
            b = sense_in[k]
            if not b["judge"] and not a.judge_only:
                continue  # 앱과 같게: 규칙이 확실하면 LLM 판단 생략
            t0 = time.time()
            r = llm.create_chat_completion(messages=b["messages"], max_tokens=80, temperature=0.2,
                                           response_format={"type": "json_object", "schema": b["schema"]})
            judged[k] = {"raw": r["choices"][0]["message"]["content"], "ms": int((time.time() - t0) * 1000),
                         "rules_need": b["rulesNeed"], "judge": b["judge"]}
            print("  judge", k, judged[k]["ms"], "ms", judged[k]["raw"][:80].replace("\n", " "), flush=True)

    if a.judge_only:
        with out.open("a", encoding="utf-8") as f:
            for k, (s, lang, typ) in zip(keys, todo):
                j = judged[k]
                try:
                    need = json.loads(j["raw"]).get("need")
                except Exception:
                    need = None
                hybrid = need if (j["judge"] and need) else j["rules_need"]
                rec = {"id": s["id"], "lang": lang, "type": typ, "model": a.name, "prompt": PROMPTS["version"],
                       "expected": s.get("need", []), "need_ai": need, "need_rules": j["rules_need"], "need_hybrid": hybrid,
                       "judge_raw": j["raw"], "judge_ms": j["ms"]}
                f.write(json.dumps(rec, ensure_ascii=False) + "\n")
        return

    print("building prompts (app pipeline) ...", flush=True)
    built = build_messages([dict(c, judgement=judged[c["key"]]["raw"]) if c["key"] in judged else c for c in base_cases],
                           a.slot, "reply")

    with out.open("a", encoding="utf-8") as f:
        for k, (s, lang, typ) in zip(keys, todo):
            b = built[k]
            t0 = time.time()
            r = llm.create_chat_completion(messages=b["messages"], max_tokens=512, temperature=0.7, top_p=0.9)
            # thinking 모델 대비: <think> 블록 제거. 앱 후처리(guard) 적용 전 원본을 저장
            text = re.sub(r"<think>.*?</think>", "", r["choices"][0]["message"]["content"], flags=re.S).strip()
            toks = r["usage"]["completion_tokens"]
            dt = time.time() - t0
            j = judged.get(k, {})
            rec = {"id": s["id"], "lang": lang, "type": typ, "model": a.name, "prompt": PROMPTS["version"],
                   "expected": s.get("need", []), "need": b["need"], "need_source": b["source"],
                   "need_rules": j.get("rules_need"), "judge_ms": j.get("ms"),
                   "stance": b["stance"], "directives": b["directives"],
                   "reply": text, "tok_s": round(toks / dt, 1)}
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
            f.flush()
            print(s["id"], lang, typ, b["need"], f"{rec['tok_s']}t/s", text[:60].replace("\n", " "), flush=True)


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
