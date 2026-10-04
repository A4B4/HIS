"""블라인드 채점.
1) python blind.py make   → out/*.jsonl 합쳐 sheet.csv(모델명 숨김, A/B/C 섞음) + key.json
2) sheet.csv 열 intent/fit/bf/lang 에 1~5점 기입
   intent=의도 파악, fit=F 공감, bf=남친다움, lang=언어 자연스러움
3) python blind.py score  → 모델별 평균(전체·언어별·성격별)
"""
import csv, json, pathlib, random, sys
from collections import defaultdict

HERE = pathlib.Path(__file__).parent
OUT = HERE / "out"
CRIT = ["intent", "fit", "bf", "lang"]


def make():
    scen = {s["id"]: s for s in json.loads((HERE / "scenarios.json").read_text(encoding="utf-8"))}
    groups = defaultdict(list)
    for p in sorted(OUT.glob("*.jsonl")):
        for r in map(json.loads, p.open(encoding="utf-8")):
            groups[(r["id"], r["lang"], r["type"])].append(r)
    rng = random.Random(42)
    key, rows = {}, []
    for k, rs in sorted(groups.items()):
        rng.shuffle(rs)
        for label, r in zip("ABCDEFG", rs):
            rid = f"{k[0]}-{k[1]}-{k[2]}-{label}"
            key[rid] = r["model"]
            s = scen[k[0]]
            rows.append({"rid": rid, "situation": s["situation"], "hidden_intent": s["intent"],
                         "user": s[k[1]], "reply": r["reply"], **{c: "" for c in CRIT}})
    with (HERE / "sheet.csv").open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    (HERE / "key.json").write_text(json.dumps(key, indent=1), encoding="utf-8")
    print(f"sheet.csv {len(rows)} rows, models={sorted(set(key.values()))}")


def score():
    key = json.loads((HERE / "key.json").read_text(encoding="utf-8"))
    agg = defaultdict(lambda: defaultdict(list))
    with (HERE / "sheet.csv").open(encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            if not all(row[c].strip() for c in CRIT):
                continue
            m = key[row["rid"]]
            _, lang, typ, _ = row["rid"].split("-")
            vals = [float(row[c]) for c in CRIT]
            for bucket in ("all", lang, typ):
                for c, v in zip(CRIT, vals):
                    agg[(m, bucket)][c].append(v)
                agg[(m, bucket)]["total"].append(sum(vals) / len(vals))
    print("model\tbucket\tn\t" + "\t".join(CRIT + ["total"]))
    for (m, b), d in sorted(agg.items()):
        avg = lambda xs: f"{sum(xs) / len(xs):.2f}"
        print(f"{m}\t{b}\t{len(d['total'])}\t" + "\t".join(avg(d[c]) for c in CRIT + ["total"]))


if __name__ == "__main__":
    {"make": make, "score": score}[sys.argv[1]]()
