// 규칙 지각만으로 욕구 정확도 측정 (LLM 없이, 컨테이너·CI에서 실행 가능). LLM 판단 대상은 [LLM] 표시 → 하이브리드에선 모델이 결정.
// 사용: npx tsx scripts/rules-accuracy.ts [시작id]   예) s25
import { readFileSync } from 'node:fs';
import { sense } from '../src/agent/MomentumSensor';
import { needsJudge } from '../src/agent/NeedJudge';

const from = process.argv[2] ?? 's01';
const scen = JSON.parse(readFileSync('audition/scenarios.json', 'utf8')).filter((x: { id: string }) => x.id >= from);
const now = new Date('2026-10-07T19:00:00');
let ok = 0;
let n = 0;
let llm = 0;
const miss: string[] = [];
for (const s of scen)
  for (const l of ['ko', 'en', 'ja']) {
    const m = sense(s[l], now);
    n++;
    if (needsJudge(m)) llm++;
    if (s.need.includes(m.need)) ok++;
    else miss.push(`${s.id}/${l}: ${m.need} (정답 ${s.need.join('|')})${needsJudge(m) ? ' [LLM]' : ' [규칙 확정 오답]'}`);
  }
process.stdout.write(`규칙 정답 ${ok}/${n} · LLM 판단 대상 ${llm}\n${miss.join('\n')}\n`);
