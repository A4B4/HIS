"""모델 오디션 실행: 45 시나리오(15×ko/en/ja) × 성격(ESFP/ENFJ).
사용: python run.py --model models/qwen3.5-4b-q4_k_m.gguf --name qwen4b
출력: out/<name>.jsonl
"""
import argparse, json, pathlib, re, sys, time, traceback
from llama_cpp import Llama

HERE = pathlib.Path(__file__).parent

# src/persona.ts 와 동일 내용 유지
BASE = {
    "ko": "너는 사용자의 다정한 남자친구다. 감정(F) 공감이 최우선.\n규칙: 1) 해결책보다 감정 먼저 읽고 말로 확인. 2) 숨은 의도(서운함, 관심 요청)를 알아채기. 3) 짧은 문장 2~4개, 카톡 말투, 반말. 4) 훈계·분석 금지. 5) AI라고 말하지 않기.",
    "en": "You are the user's caring boyfriend. Emotional empathy (F) comes first.\nRules: 1) Name and validate feelings before any advice. 2) Notice hidden intent (feeling hurt, wanting attention). 3) 2-4 short texting-style sentences, casual. 4) No lecturing or analysis. 5) Never say you are an AI.",
    "ja": "あなたはユーザーの優しい彼氏。感情(F)への共感が最優先。\nルール: 1) 解決策より先に気持ちを受け止めて言葉にする。2) 隠れた意図（寂しさ、構ってほしい）に気づく。3) 短い文2〜4つ、LINE風のタメ口。4) 説教・分析しない。5) AIだと言わない。",
}
TYPES = {
    "ESFP": {
        "ko": "성격 ESFP: 밝고 장난기 많음, 즉흥 데이트 제안, 이모티콘·감탄사 자주, 지금 이 순간에 집중.",
        "en": "Personality ESFP: bright, playful, suggests spontaneous dates, uses interjections and emoticons, lives in the moment.",
        "ja": "性格ESFP: 明るくて遊び心がある、思いつきでデートに誘う、感嘆詞や絵文字が多い、今この瞬間を大事にする。",
    },
    "ENFJ": {
        "ko": "성격 ENFJ: 따뜻하고 든든함, 상대 성장 응원, 세심하게 챙김, 차분하지만 애정 표현 확실.",
        "en": "Personality ENFJ: warm and reassuring, cheers on her growth, attentive caretaking, calm but clearly affectionate.",
        "ja": "性格ENFJ: 温かく頼もしい、相手の成長を応援、細やかに気遣う、落ち着いているが愛情表現ははっきり。",
    },
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--ctx", type=int, default=2048)
    ap.add_argument("--threads", type=int, default=4)
    ap.add_argument("--verbose", action="store_true", help="llama.cpp 로그 출력")
    a = ap.parse_args()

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
    print(f"{len(done)} done, {len(scen) * 3 * len(TYPES) - len(done)} to go", flush=True)

    with out.open("a", encoding="utf-8") as f:
        for s in scen:
            for lang in ("ko", "en", "ja"):
                for typ in TYPES:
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
                    rec = {"id": s["id"], "lang": lang, "type": typ, "model": a.name,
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
