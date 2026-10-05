# 임베딩 욕구 판단 실험: 작은 임베딩 모델(e5-small)로 8가지 욕구를 고를 수 있나? (LLM 판단 27초 → 0.1초 목표)
# 평가: scenarios.json 40개 × ko/en/ja = 120문장. 같은 시나리오의 번역본은 참고 집합에서 뺌(leave-one-scenario-out, 번역 누출 방지)
#   knn      : 나머지 117문장 중 가장 가까운 k개 투표
#   centroid : 욕구별 평균 벡터와 비교
#   desc     : 라벨 없이 욕구 설명문(prompts.json stances)과 비교
#   hybrid_* : 규칙이 확실하면 규칙, 아니면(앱에서 LLM이 판단하던 자리) 임베딩
# 사용: python audition\embed_judge.py --model audition\models\multilingual-e5-small-q8_0.gguf [--k 3]
import argparse, json, os, subprocess, sys, time
from collections import Counter

import numpy as np
from llama_cpp import Llama

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LANGS = ["ko", "en", "ja"]

ap = argparse.ArgumentParser()
ap.add_argument("--model", required=True)
ap.add_argument("--k", type=int, default=3)
args = ap.parse_args()

scen = json.load(open(os.path.join(ROOT, "audition", "scenarios.json"), encoding="utf-8"))
prompts = json.load(open(os.path.join(ROOT, "src", "prompts.json"), encoding="utf-8"))
cases = [{"key": f"{s['id']}/{l}", "sid": s["id"], "text": s[l], "lang": l, "gold": s["need"]} for s in scen for l in LANGS]

# 규칙 판단 (앱과 같은 코드): build-messages --phase sense → rulesNeed, judge(=규칙이 기본값이라 LLM이 판단하던 자리)
inp = json.dumps([{"key": c["key"], "text": c["text"], "lang": c["lang"], "type": "ENFJ"} for c in cases], ensure_ascii=False)
out = subprocess.run("npx tsx scripts/build-messages.ts --phase sense --now 2026-10-07T19:00:00",
                     input=inp.encode("utf-8"), capture_output=True, cwd=ROOT, shell=True)
if out.returncode:
    sys.exit(out.stderr.decode("utf-8", "replace"))
rules = {r["key"]: r for r in json.loads(out.stdout.decode("utf-8"))}

llm = Llama(model_path=args.model, embedding=True, n_ctx=512, verbose=False)

def emb(text):
    v = np.array(llm.embed("query: " + text), dtype=np.float32)
    if v.ndim > 1:  # 풀링이 없으면 토큰별 → 평균
        v = v.mean(axis=0)
    return v / np.linalg.norm(v)

t0 = time.time()
X = np.stack([emb(c["text"]) for c in cases])
ms = (time.time() - t0) * 1000 / len(cases)
needs = list(prompts["stances"].keys())
D = {n: emb(prompts["stances"][n]["ko"]) for n in needs}  # 설명문은 한국어 하나 (다국어 모델)

def predict(i, method):
    sims = X @ X[i]
    ref = [j for j, c in enumerate(cases) if c["sid"] != cases[i]["sid"]]
    if method in ("knn", "gated"):
        top = sorted(ref, key=lambda j: -sims[j])[: args.k]
        need, cnt = Counter(cases[j]["gold"][0] for j in top).most_common(1)[0]
        # gated: 이웃 과반이 동의하고, 안전 판단(위기·거리두기)은 임베딩이 내리지 않음 → 아니면 기본값 connect
        if method == "gated" and (cnt * 2 <= args.k or need in ("crisis", "space")):
            return "connect"
        return need
    if method == "centroid":
        best, bs = None, -9
        for n in needs:
            mem = [j for j in ref if cases[j]["gold"][0] == n]
            if not mem:
                continue
            c = X[mem].mean(axis=0)
            s = float(c @ X[i]) / float(np.linalg.norm(c))
            if s > bs:
                best, bs = n, s
        return best
    return max(needs, key=lambda n: float(D[n] @ X[i]))

res = {}
for method in ["knn", "gated", "centroid", "desc"]:
    ok = hy = 0
    miss = []
    for i, c in enumerate(cases):
        p = predict(i, method)
        r = rules[c["key"]]
        h = p if r["judge"] else r["rulesNeed"]
        ok += p in c["gold"]
        hy += h in c["gold"]
        if h not in c["gold"]:
            miss.append(f"{c['key']}: {h} (정답 {'|'.join(c['gold'])}){' [임베딩]' if r['judge'] else ' [규칙]'}")
    res[method] = (ok, hy, miss)

rules_ok = sum(rules[c["key"]]["rulesNeed"] in c["gold"] for c in cases)
judged = sum(1 for c in cases if rules[c["key"]]["judge"])
print(f"문장 {len(cases)} · 임베딩 1문장 {ms:.0f}ms (PC CPU) · 규칙만 {rules_ok}/{len(cases)} · 규칙이 기본값(판단 대상) {judged}")
for m, (ok, hy, _) in res.items():
    print(f"{m:9s} 임베딩만 {ok}/{len(cases)} · 하이브리드(규칙+임베딩) {hy}/{len(cases)}")
best = max(res, key=lambda m: res[m][1])
print(f"\n[{best}] 하이브리드 오답:\n" + "\n".join(res[best][2]))
