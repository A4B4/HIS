// 대화 상태와 흐름: 저장·복원, 선톡(시간대·일정 안부), 답장 생성(엔진 → 후처리 → 타이핑 호흡).
// 답장 중에 새 메시지가 오면 끝난 뒤 최신 대화 기준으로 한 번 더 답한다.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { Engine } from '../engine';
import { mockEngine } from '../engine';
import { finalizeReply } from '../guard';
import { runTurn } from '../agent/ExecutionBottleneck';
import { sense } from '../agent/MomentumSensor';
import type { Lang } from '../i18n';
import { stats } from '../llm';
import { splitIntoBubbles, timeSlot, type Msg } from '../logic';
import { planPacing, remainingThink } from '../pacing';
import { firstTalk, type MbtiType } from '../persona';
import { clearFollowups, dueFollowups, followupNote, followupTemplate, markDelivered, nextFollowAt, registerFromMessage } from '../proactive';
import { loadMsgs, saveMsgs } from '../storage';

const SILENCE_MS = 3 * 60 * 60 * 1000; // 3시간 무응답 시 선톡
const uid = () => Math.random().toString(36).slice(2);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// 마지막 사용자 메시지 id (답장 대상 추적)
function lastUserId(list: Msg[]): string | undefined {
  for (let i = list.length - 1; i >= 0; i--) if (list[i].sender === 'me') return list[i].id;
}

// 마지막 연속 사용자 메시지 묶음 (분위기 판단·후처리 기준)
function lastUserText(list: Msg[]): string {
  const out: string[] = [];
  for (let i = list.length - 1; i >= 0 && list[i].sender === 'me'; i--) out.unshift(list[i].text);
  return out.join('\n');
}

interface Opts {
  ready: boolean; // 설정 로드 완료
  engine: Engine;
  lang: Lang;
  type: MbtiType;
  name: string; // 알림 제목용
}

export function useChat({ ready, engine, lang, type, name }: Opts) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  const msgsRef = useRef<Msg[]>([]);
  const opts = useRef({ engine, lang, type, name });
  useEffect(() => {
    opts.current = { engine, lang, type, name };
  }, [engine, lang, type, name]);
  const busy = useRef(false);
  const answered = useRef<string | undefined>(undefined); // 마지막으로 답한 사용자 메시지 id
  const restored = useRef(false); // 복원 전에는 저장하지 않음 (빈 목록이 기존 대화를 덮어쓰는 것 방지)

  const commit = useCallback((next: Msg[]) => {
    msgsRef.current = next;
    setMsgs(next);
  }, []);
  const push = useCallback((m: Msg) => commit([...msgsRef.current, m]), [commit]);

  const sendBursts = useCallback(async (text: string, userText = '') => {
    const parts = splitIntoBubbles(text);
    const plan = planPacing(userText, parts);
    for (let i = 0; i < parts.length; i++) {
      setTyping(true);
      await wait(plan.typing[i]);
      setTyping(false);
      push({ id: uid(), sender: 'bf', text: parts[i], ts: Date.now() });
      await wait(plan.gaps[i]);
    }
  }, [push]);

  // 일정 안부 선톡: 끝난 일정이 있으면 먼저 말을 건다. 다른 답장 중이면 그 뒤에 실행.
  const deliverDue = useCallback(async (): Promise<boolean> => {
    if (busy.current) return false;
    const due = await dueFollowups();
    if (!due.length || busy.current) return false;
    busy.current = true;
    try {
      for (const f of due) {
        await markDelivered(f.id); // 중복 발송 방지: 먼저 표시
        const { engine: eng, lang: l, type: ty } = opts.current;
        const fallback = followupTemplate(f.event, l);
        const raw =
          eng === mockEngine
            ? fallback
            : await eng.reply(msgsRef.current, l, ty, followupNote(f.event, l)).catch((e) => {
                stats.lastError = String(e?.message ?? e);
                return fallback;
              });
        await sendBursts(finalizeReply('', raw, l));
      }
    } finally {
      busy.current = false;
    }
    return true;
  }, [sendBursts]);

  // 답하지 않은 사용자 메시지가 남아 있으면 계속 답한다 (답장 중 새로 온 메시지 포함).
  const respond = useCallback(async () => {
    if (busy.current) return; // 진행 중인 루프가 끝날 때 새 메시지를 확인함
    busy.current = true;
    try {
      while (lastUserId(msgsRef.current) && lastUserId(msgsRef.current) !== answered.current) {
        const { engine: eng, lang: l, type: ty } = opts.current;
        const userText = lastUserText(msgsRef.current);
        const pre = planPacing(userText, [], Math.random, sense(userText).intensity);
        await wait(pre.read);
        commit(msgsRef.current.map((m) => (m.sender === 'me' && !m.read ? { ...m, read: true } : m)));
        const history = msgsRef.current;
        answered.current = lastUserId(history);
        const t0 = Date.now();
        // 지각 → 판단 → 실행 (src/agent)
        const text = await runTurn(eng, history, userText, l, ty)
          .then((r) => r.text)
          .catch(async (e) => {
            stats.lastError = String(e?.message ?? e); // 설정 > AI 모델에 표시
            return finalizeReply(userText, await mockEngine.reply(history, l, ty), l);
          });
        await wait(remainingThink(pre, Date.now() - t0)); // 생성 시간은 고민 시간에서 차감
        await sendBursts(text, userText);
      }
    } finally {
      busy.current = false;
    }
    deliverDue(); // 답장 중에 안부 시각이 지났으면 이어서
  }, [sendBursts, commit, deliverDue]);

  // 복원 + 선톡 (설정 로드 후 1회)
  useEffect(() => {
    if (!ready) return;
    loadMsgs().then(async (saved) => {
      restored.current = true;
      commit(saved);
      answered.current = lastUserId(saved); // 복원된 대화는 이미 답한 것으로 간주
      if (await deliverDue()) return respond(); // 일정 안부가 있으면 시간대 선톡 대신
      const last = saved[saved.length - 1];
      if (last && Date.now() - last.ts <= SILENCE_MS) return;
      busy.current = true;
      await wait(700);
      await sendBursts(firstTalk[timeSlot()][opts.current.lang].join('\n'));
      busy.current = false;
      respond(); // 선톡 중 보낸 메시지가 있으면 답장
    });
  }, [ready, sendBursts, respond, commit, deliverDue]);

  // 앱으로 돌아올 때(알림 탭 포함) 밀린 안부 확인
  useEffect(() => {
    if (!ready) return;
    const sub = AppState.addEventListener('change', (s) => s === 'active' && deliverDue());
    return () => sub.remove();
  }, [ready, deliverDue]);

  // 앱을 켜둔 채 안부 시각이 되면 바로 도착 (알림 없이)
  const [timerTick, setTimerTick] = useState(0);
  useEffect(() => {
    if (!ready) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    nextFollowAt().then((at) => {
      if (at == null) return;
      const delay = Math.min(Math.max(at - Date.now(), 1000), 2_147_000_000);
      timer = setTimeout(() => deliverDue().finally(() => setTimerTick((n) => n + 1)), delay);
    });
    return () => clearTimeout(timer);
  }, [ready, deliverDue, timerTick, msgs.length]);

  useEffect(() => {
    if (restored.current) saveMsgs(msgs);
  }, [msgs]);

  const send = (text: string) => {
    const t = text.trim();
    if (!t) return;
    push({ id: uid(), sender: 'me', text: t, ts: Date.now() });
    respond();
    const { name: n, lang: l } = opts.current;
    registerFromMessage(t, n, l).catch(() => {}); // 일정이면 안부 예약
  };

  const clear = () => {
    commit([]);
    clearFollowups();
  };

  return { msgs, typing, send, clear };
}
