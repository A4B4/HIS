// 오디션용 기억 파이프라인 (앱과 같은 코드).
// --phase reflect : 입력 [{key,lang,type,chat:[["me"|"bf", text]...]}] → [{key, messages, schema}]
// --phase reply   : 입력 [{key,lang,type,chat,extracted,probe}] → [{key, memories, recalled, thread, messages}]
//   extracted = reflect 단계 LLM 출력(JSON 문자열), probe = 며칠 뒤 그녀가 보내는 메시지
import { readFileSync } from 'node:fs';
import { buildMessages } from '../src/messages';
import { buildReflectMessages, parseReflection } from '../src/memory/reflect';
import { emptyStore, mergeMemories, memoryNote, recallMemories, threadToAsk } from '../src/memory/logic';
import { regulate } from '../src/agent/CognitiveRegulator';
import { sense } from '../src/agent/MomentumSensor';
import prompts from '../src/prompts.json';
import type { Lang } from '../src/i18n';
import type { Msg } from '../src/logic';
import type { MbtiType } from '../src/persona';

const arg = (n: string) => {
  const i = process.argv.indexOf(n);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const phase = arg('--phase') ?? 'reflect';
const T0 = new Date('2026-10-05T21:00:00').getTime(); // 대화 시각
const LATER = T0 + 2 * 86_400_000; // probe 시각 (이틀 뒤)
type Case = { key: string; lang: Lang; type: MbtiType; chat: [string, string][]; extracted?: string; probe?: string };
const cases: Case[] = JSON.parse(readFileSync(0, 'utf8'));
const msgs = (c: Case): Msg[] => c.chat.map(([s, text], i) => ({ id: String(i), sender: s === 'me' ? 'me' : 'bf', text, ts: T0 + i * 60_000 }));

const out = cases.map((c) => {
  if (phase === 'reflect') return { key: c.key, messages: buildReflectMessages(msgs(c), emptyStore(), c.lang, c.type, ''), schema: prompts.reflect_schema };
  const ex = parseReflection(c.extracted ?? '') ?? { memories: [], resolved: [] };
  const store = mergeMemories(emptyStore(), ex, T0 + c.chat.length * 60_000);
  const probe = c.probe ?? '';
  const recalled = recallMemories(store, probe, LATER);
  const s = regulate(sense(probe, new Date(LATER)), c.lang);
  const note = [s.note, s.stance === 'crisis' ? '' : memoryNote(recalled, c.lang)].filter(Boolean).join('\n');
  const history: Msg[] = [...msgs(c), { id: 'p', sender: 'me', text: probe, ts: LATER }];
  return {
    key: c.key,
    memories: store.items.map((m) => ({ kind: m.kind, key: m.key, text: m.text, weight: m.weight })),
    recalled: recalled.map((m) => m.key),
    thread: threadToAsk(store, LATER)?.key ?? null,
    messages: buildMessages(history, c.lang, c.type, '', note || undefined),
  };
});
process.stdout.write(JSON.stringify(out));
