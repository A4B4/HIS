// 오디션용: 앱과 똑같은 3계층 파이프라인으로 LLM 입력 메시지를 만든다 (단일 원본 유지).
// --phase sense : 입력 [{key,text,lang,type}] → [{key, messages, schema, rulesNeed}]  (LLM 욕구 판단용)
// --phase reply : 입력 [{key,text,lang,type,judgement?}] → [{key, messages, stance, directives, need, source, feeling}]
// --now ISO시각 : 가상 일과·일정 기준 시각
import { readFileSync } from 'node:fs';
import { buildMessages } from '../src/messages';
import { sense } from '../src/agent/MomentumSensor';
import { regulate } from '../src/agent/CognitiveRegulator';
import { mergeJudgement, parseJudgement, SENSE_INSTRUCTION, SENSE_SCHEMA } from '../src/agent/NeedJudge';
import type { Lang } from '../src/i18n';
import type { MbtiType } from '../src/persona';

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const now = arg('--now') ? new Date(arg('--now')!) : new Date();
const phase = arg('--phase') ?? 'reply';
type Case = { key: string; text: string; lang: Lang; type: MbtiType; judgement?: string };
const cases: Case[] = JSON.parse(readFileSync(0, 'utf8'));
const history = (c: Case) => [{ id: '1', sender: 'me' as const, text: c.text, ts: now.getTime() }];

const out = cases.map((c) => {
  const rules = sense(c.text, now);
  if (phase === 'sense') {
    return { key: c.key, messages: buildMessages(history(c), c.lang, c.type, '', SENSE_INSTRUCTION), schema: SENSE_SCHEMA, rulesNeed: rules.need };
  }
  const m = c.judgement != null ? mergeJudgement(rules, parseJudgement(c.judgement)) : rules;
  const s = regulate(m, c.lang, now);
  return {
    key: c.key,
    messages: buildMessages(history(c), c.lang, c.type, '', s.note || undefined),
    stance: s.stance,
    directives: s.directives,
    need: m.need,
    source: m.source,
    feeling: m.feeling ?? '',
  };
});
process.stdout.write(JSON.stringify(out));
