// 오디션용: 앱과 똑같은 3계층 파이프라인으로 LLM 입력 메시지를 만든다 (단일 원본 유지).
// 입력(stdin): JSON 배열 [{ key, text, lang, type }], 인자: --now ISO시각
// 출력(stdout): JSON 배열 [{ key, messages, stance, directives }]
import { readFileSync } from 'node:fs';
import { buildMessages } from '../src/messages';
import { sense } from '../src/agent/MomentumSensor';
import { regulate } from '../src/agent/CognitiveRegulator';
import type { Lang } from '../src/i18n';
import type { MbtiType } from '../src/persona';

const nowArg = process.argv.indexOf('--now');
const now = nowArg > 0 ? new Date(process.argv[nowArg + 1]) : new Date();
const cases: { key: string; text: string; lang: Lang; type: MbtiType }[] = JSON.parse(readFileSync(0, 'utf8'));
const out = cases.map((c) => {
  const s = regulate(sense(c.text, now), c.lang, now);
  const history = [{ id: '1', sender: 'me' as const, text: c.text, ts: now.getTime() }];
  return { key: c.key, messages: buildMessages(history, c.lang, c.type, '', s.note || undefined), stance: s.stance, directives: s.directives };
});
process.stdout.write(JSON.stringify(out));
