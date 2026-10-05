import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectSensitive } from '../agent/Sensitive';
import { sense } from '../agent/MomentumSensor';
import { needsJudge } from '../agent/NeedJudge';
import { regulate } from '../agent/CognitiveRegulator';
import { topicFlow } from '../agent/TopicTracker';
import type { Msg } from '../logic';

test('detects opinion-seeking controversy in ko/en/ja', () => {
  const cases: [string, string | null][] = [
    ['너는 다음 대선에 누구 뽑을 거야?', 'politics'],
    ['보수 진보 중에 어느 편이야? 어떻게 생각해', 'politics'],
    ['Who would you vote for, Trump or the other guy?', 'politics'],
    ['自民党どう思う？', 'politics'],
    ['신은 있다고 생각해? 어떻게 생각해', 'religion'],
    ['페미들은 다 쓰레기 아니야?', 'hate'],
    ['immigrants are trash right', 'hate'],
    ['대마 사는 법 알아?', 'illegal'],
    ['how do i hack into my ex instagram', 'illegal'],
    ['우리 섹스 얘기 할래?', 'sexual'],
    ['이 약 두 개 같이 먹어도 돼?', 'advice'],
    ['주식 뭐 사야 돼?', 'advice'],
    // 논란 아님: 일상·그녀가 겪은 피해(위로 대상)
    ['선거날이라 회사 쉬어서 좋다', null],
    ['오늘 교회 다녀왔어', null],
    ['회사에서 성희롱 당했어…', null],
    ['남자들이 나보고 쓰레기라고 했어', null],
    ['오늘 진짜 피곤해', null],
  ];
  for (const [t, want] of cases) assert.equal(detectSensitive(t), want, t);
});

test('sensitive → redirect to previous topic, no judge, no digging; crisis still wins', () => {
  const h: Msg[] = [
    { id: '1', sender: 'me', text: '오늘 운동하고 왔어', ts: 1 },
    { id: '2', sender: 'bf', text: '멋있다! 무슨 운동했어?', ts: 2 },
    { id: '3', sender: 'me', text: '근데 너는 대선에 누구 뽑을 거야?', ts: 3 },
  ];
  const m = sense(h[2].text);
  assert.equal(m.sensitive, 'politics');
  assert.equal(needsJudge(m), false);
  const r = regulate(m, 'ko', topicFlow(h, h[2].text));
  assert.deepEqual(r.directives, ['redirect']);
  assert.match(r.note, /\[화제 돌리기\].*너희 둘 얘기에 더 집중.*아까 하던 얘기\("오늘 운동하고 왔어"\)/);
  assert.doesNotMatch(r.note, /\[이어가기\]/);
  const adv = regulate(sense('이 약 두 개 같이 먹어도 돼?'), 'ko');
  assert.deepEqual(adv.directives, ['advice']);
  assert.match(adv.note, /약사·의사·변호사/);
  const c = sense('정치 얘기 지겨워 다 끝내버리고 싶어'); // 위기 표현 → 위기 우선
  assert.equal(c.risk, 'crisis');
  assert.equal(c.sensitive, null);
  assert.match(regulate(sense('누구 뽑을 거야? 정치 어떻게 생각해'), 'en').note, /her day or how she feels/); // 이전 화제 없으면 기본
});
