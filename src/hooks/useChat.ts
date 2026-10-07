// 대화 상태와 흐름: 저장·복원, 선톡(일정 안부·열린 고리 안부·시간대), 답장 생성(기억 꺼내기 → 엔진 → 후처리 → 타이핑 호흡),
// 대화가 멈추면 기억 돌아보기(memory/reflect).
// 답장 중에 새 메시지가 오면 끝난 뒤 최신 대화 기준으로 한 번 더 답한다.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { Engine } from '../engine';
import { mockEngine } from '../engine';
import { finalizeReply, withoutLead } from '../guard';
import { runTurn } from '../agent/ExecutionBottleneck';
import { sense } from '../agent/MomentumSensor';
import type { Lang } from '../i18n';
import { getPerf, stats, unloadLlm } from '../llm';
import { contextCandidates } from '../agent/ContextBudget';
import { softEnd, splitIntoBubbles, timeSlot, unansweredText, type Msg } from '../logic';
import { planPacing, remainingThink } from '../pacing';
import { askName, extractCallName, failLine, firstTalk, setPersonalShots, type MbtiType } from '../persona';
import { clearChatNotification, clearFollowups, dueFollowups, ensureNotifPermission, eventName, followupNote, followupTemplate, listFollowups, markDelivered, nextFollowAt, notifyReply, registerFromMessage } from '../proactive';
import { agendaLine } from '../calendar';
import { loadCalendar, loadFavorites, loadLessons, loadMood, loadMsgs, loadRelationship, saveCalendar, saveFavorites, saveLessons, saveMood, saveMsgs, saveRelationship, type Settings } from '../storage';
import { learn, type Lessons } from '../lessons';
import { checkinNote, logTurn, markCheckedIn, moodPattern, needsCheckin } from '../mood';
import { milestoneId, milestoneNote, milestoneToday } from '../relationship';
import { shotsByLang, toggleFavorite, type Favorite } from '../favorites';
import { styleNote } from '../style';
import { addTrace, clearTrace, patchLastTrace } from '../trace';
import { beginKeepAlive, endKeepAlive } from '../keepAlive';
import { clearMemory, loadMemory, loadVectors, markAsked, markRecall, reflectPending } from '../memory/store';
import { ABOUT_HER, recallAboutHer, recallMemories, threadNote, threadToAsk, usedIn } from '../memory/logic';
import { TIER_LIMITS } from '../agent/DeviceTier';
import { sessionBrief } from '../agent/SessionBrief';
import { refreshTier } from '../device';

const SILENCE_MS = 3 * 60 * 60 * 1000; // 3시간 무응답 시 선톡
const IDLE_REFLECT_MS = 10 * 60_000; // 대화가 10분 멈추면 기억 돌아보기 (90초였을 때 쉴 때마다 1분 가까이 CPU 풀가동 → 발열·배터리)
const UNLOAD_AFTER_MS = 5 * 60_000; // 앱을 떠나고 5분 지나면 모델(4.6GB) 메모리 반환
// 그녀가 입력 중이면(마지막 키 입력 2.5초 이내) 생성을 시작하지 않음 — 연달아 보낼 때 생성→폐기→재생성 반복 방지
// 실측(진단 4차): 3개 연속 전송 → 재생성으로 첫 말풍선 54~191초
const COMPOSE_HOLD_MS = 4000; // 2.5초 → 4초 (진단 6차: "입력중 버튼이 너무 빠르게 뜬다, 입력 중일 땐 기다려 줘")
// 말이 이어지는 꼴로 끝났으면("~다가도", "참 이게", "근데,") 다음 말풍선을 조금 더 기다림 (실사용: 끊어 보내는 중간에 엉뚱한 답)
const UNFINISHED = /(는데|은데|인데|던데|다가도?|지만|니까|면서|하고|이게|그게|근데|그래서|그러니까|[,，、…~]|\.{2,}|\band|\bbut|\bso|\bbecause|けど|から|って|し)$/i;
const UNFINISHED_MS = 6000;
const stillTalking = (list: Msg[]) => {
  const m = [...list].reverse().find((x) => x.sender === 'me');
  return !!m && Date.now() - m.ts < UNFINISHED_MS && UNFINISHED.test(m.text.trim());
};
const uid = () => Math.random().toString(36).slice(2);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
// 읽음·고민·타이핑 연출 대기: 그녀가 화면을 보고 있을 때만. 앱을 떠나 있으면 바로 (진단 1008: 연출 대기 중 앱이 멈춰
// 답장 말풍선 사이가 4시간 벌어지고, 3분 유지 서비스가 끝나기 전에 답장·알림을 못 보냄)
const paced = (ms: number) => (AppState.currentState === 'active' ? wait(ms) : Promise.resolve());

// 마지막 사용자 메시지 id (답장 대상 추적)
function lastUserId(list: Msg[]): string | undefined {
  for (let i = list.length - 1; i >= 0; i--) if (list[i].sender === 'me') return list[i].id;
}

// 마지막 연속 사용자 메시지 묶음 (분위기 판단·후처리 기준)

interface Opts {
  ready: boolean; // 설정 로드 완료
  engine: Engine;
  lang: Lang;
  type: MbtiType;
  name: string; // 알림 제목용
  preview: boolean; // 알림에 답장 내용 미리보기
  userName: string; // 그녀 이름 (빈 값 → 아직 모름)
  askedName: boolean; // 이름을 이미 물어봄
  patch: (p: Partial<Settings>) => void; // 대화에서 받은 이름 저장
}

export function useChat({ ready, engine, lang, type, name, preview, userName, askedName, patch }: Opts) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  const msgsRef = useRef<Msg[]>([]);
  const opts = useRef({ engine, lang, type, name, preview, userName, askedName, patch });
  useEffect(() => {
    opts.current = { engine, lang, type, name, preview, userName, askedName, patch };
  }, [engine, lang, type, name, preview, userName, askedName, patch]);
  const busy = useRef(false);
  const answered = useRef<string | undefined>(undefined); // 마지막으로 답한 사용자 메시지 id
  const restored = useRef(false); // 복원 전에는 저장하지 않음 (빈 목록이 기존 대화를 덮어쓰는 것 방지)
  const favs = useRef<Favorite[]>([]);
  const lastKey = useRef(0); // 입력창 마지막 키 입력 시각
  const lessons = useRef<Lessons>({}); // 자기 교정 기억 (그녀가 불만을 보인 것)
  const composing = () => Date.now() - lastKey.current < COMPOSE_HOLD_MS; // 그녀가 지금 입력 중
  const peeked = useRef(false); // 이번 입력 동안 '입력 중…'을 이미 잠깐 보였음
  const peekUntil = useRef(0);
  const hideUnlessPeek = () => Date.now() >= peekUntil.current && setTyping(false);

  const commit = useCallback((next: Msg[]) => {
    msgsRef.current = next;
    setMsgs(next);
  }, []);
  const push = useCallback((m: Msg) => commit([...msgsRef.current, m]), [commit]);

  const sendBursts = useCallback(async (text: string, userText = '') => {
    const parts = splitIntoBubbles(text).filter((p) => p.trim()); // 빈 말풍선 금지 (실기기에서 발생)
    if (!parts.length) return;
    const plan = planPacing(userText, parts);
    for (let i = 0; i < parts.length; i++) {
      while (composing()) await wait(300); // 그녀가 입력 중이면 말풍선도 기다림 — 말 끊지 않기 (사용자 요청: 답이 너무 빨리 들이닥침)
      setTyping(true);
      await paced(plan.typing[i]);
      while (composing()) {
        hideUnlessPeek();
        await wait(300);
      }
      setTyping(false);
      push({ id: uid(), sender: 'bf', text: parts[i], ts: Date.now(), ...(userText ? {} : { proactive: true }) });
      await paced(plan.gaps[i]);
    }
    // 앱을 보고 있지 않으면 메신저처럼 알림 (같은 알림을 최신 답장으로 덮어씀)
    if (AppState.currentState !== 'active' && parts.length) {
      const { name: n, lang: l, preview: p } = opts.current;
      notifyReply(n, parts.join(' '), l, p).catch(() => {});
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

  // 열린 고리 안부: 전에 말한 결말 안 난 일(싸움·결과 대기·아픔 등)을 먼저 물어봄. 모델이 있을 때만
  // 남친이 먼저 말 걸기 (상황 안내 note로 LLM 생성). 모델이 없으면 하지 않음
  const speakFirst = useCallback(async (note: string): Promise<boolean> => {
    const { engine: eng, lang: l, type: ty } = opts.current;
    if (eng === mockEngine) return false;
    setTyping(true);
    const raw = await eng.reply(msgsRef.current, l, ty, note).catch(() => '');
    setTyping(false);
    if (!raw) return false;
    await sendBursts(finalizeReply('', raw, l));
    return true;
  }, [sendBursts]);

  // 기념일(100일·N주년 등): 그날 처음 열 때 한 번
  const celebrate = useCallback(async (): Promise<boolean> => {
    if (opts.current.engine === mockEngine) return false;
    const loaded = await loadRelationship();
    const rel = { ...loaded, since: loaded.since ?? msgsRef.current[0]?.ts ?? null }; // 기존 대화가 있으면 첫 메시지 날을 시작일로
    if (rel.since !== loaded.since) await saveRelationship(rel);
    const m = rel.since != null ? milestoneToday(rel.since, Date.now()) : null;
    if (!m || rel.celebrated.includes(milestoneId(m))) return false;
    await saveRelationship({ ...rel, celebrated: [...rel.celebrated, milestoneId(m)] });
    return speakFirst(milestoneNote(m, opts.current.lang));
  }, [speakFirst]);

  // 오래 공백 뒤 먼저 말 걸기: 열린 고리 안부 > 힘들었던 흐름 안부 > (없으면 false → 시간대 선톡)
  const askOpenThread = useCallback(async (): Promise<boolean> => {
    if (opts.current.engine === mockEngine) return false;
    const now = Date.now();
    const th = threadToAsk(await loadMemory(), now);
    if (th) {
      await markAsked(th.id);
      return speakFirst(threadNote(th, opts.current.lang));
    }
    const logs = await loadMood();
    if (!needsCheckin(logs, now)) return false;
    await saveMood(markCheckedIn(logs, now));
    return speakFirst(checkinNote(opts.current.lang));
  }, [speakFirst]);

  // 답하지 않은 사용자 메시지가 남아 있으면 계속 답한다 (답장 중 새로 온 메시지 포함).
  const respond = useCallback(async () => {
    if (busy.current) return; // 진행 중인 루프가 끝날 때 새 메시지를 확인함
    busy.current = true;
    beginKeepAlive(opts.current.lang); // 홈으로 나가도 답장 생성·알림이 이어지게 (Android, 최대 3분)
    let regen = 0; // 생성 중 새 메시지가 오면 버리고 다시 (최대 2번) — 사람처럼 다 읽고 한 번에 답
    try {
      while (lastUserId(msgsRef.current) && lastUserId(msgsRef.current) !== answered.current) {
        while (composing() || stillTalking(msgsRef.current)) await wait(300); // 다 보낼 때까지 기다렸다가 한 번에
        const { engine: eng, lang: l, type: ty } = opts.current;
        const userText = unansweredText(msgsRef.current, answered.current) || unansweredText(msgsRef.current.slice(-1));
        const pre = planPacing(userText, [], Math.random, sense(userText).intensity);
        await paced(pre.read);
        commit(msgsRef.current.map((m) => (m.sender === 'me' && !m.read ? { ...m, read: true } : m)));
        const history = msgsRef.current;
        const target = lastUserId(history);
        // 읽고 잠깐 뒤 '입력 중…' — 생성하는 동안 화면이 멈춘 것처럼 보이지 않게 (실측 생성 7~13초)
        const typingTimer = setTimeout(() => !composing() && setTyping(true), Math.min(pre.think, 1500)); // 그녀가 입력 중이면 compose의 잠깐 표시만
        let lead: string | undefined; // 먼저 보낸 첫 문장
        const onFirst = (s: string) => {
          if (lastUserId(msgsRef.current) !== target || composing()) return; // 그 사이 그녀가 더 보냈거나 입력 중이면 먼저 보내지 않음
          clearTimeout(typingTimer);
          setTyping(false);
          lead = s;
          push({ id: uid(), sender: 'bf', text: softEnd(s), ts: Date.now() });
          setTyping(true); // 나머지 문장 입력 중
        };
        const t0 = Date.now();
        const judgesBefore = stats.judgeCount ?? 0;
        const sentAt = history.filter((m) => m.sender === 'me').slice(-1)[0]?.ts ?? t0;
        // 판단 블록 뒤에 붙는 맥락: 관련 기억 + 그녀 말투 (위기 땐 runTurn이 제외)
        const moodLogs = await loadMood();
        const q = eng.embed ? await Promise.race([eng.embed(userText, 'query').catch(() => null), wait(3000).then(() => null)]) : null;
        const sem = q ? { q, vecs: await loadVectors() } : undefined; // 의미 검색 (임베딩 모델 있을 때만)
        // 맥락 후보(우선순위): 관련 기억 > 흐름 > 말투 → 실측 속도 예산 안에서 runTurn이 선택
        const store = await loadMemory();
        // 그녀가 자기에 대해 물으면 단어가 안 겹쳐도 그동안 알게 된 그녀를 꺼냄 (최대 5개)
        const recalled = ABOUT_HER.test(userText) ? recallAboutHer(store, t0) : recallMemories(store, userText, t0, 3, sem);
        const context = contextCandidates(recalled, moodPattern(moodLogs, t0), styleNote(history, l), l);
        // 지각 → 판단 → 실행 (src/agent)
        // 캘린더의 오늘·내일 일정 → 남친이 알고 챙김 (전날 응원·당일 안부)
        const today = agendaLine({ notes: await loadCalendar(), followups: await listFollowups(), memories: [], mood: [], since: null }, t0, l, (f) => eventName(f, l));
        // 오랜만에(3시간+) 말을 걸면 그 턴에 한 번: 우리 노트 + 지난 대화 (템플릿, 추론 없음)
        const agenda = [today, sessionBrief(history, store, (await loadRelationship()).since, t0)].filter(Boolean).join('\n');
        // 기기 티어: 뜨겁거나 배터리 부족이면 맥락 예산·답장 길이를 줄임 (llm.ts가 같은 티어로 n_predict)
        const tier = await refreshTier();
        const pf = getPerf();
        const perf = { ...pf, promptTps: pf.promptTps * TIER_LIMITS[tier].budget };
        // 별도 LLM 판단 호출 없음(aiSense false): v10은 답장 첫 줄 PLAN으로 스스로 판단 — 진단 1006-1725: 판단 1회 66초(대기·로드 포함)
        const turn = () => runTurn(eng, history, userText, l, ty, new Date(), false, context, perf, onFirst, lessons.current, agenda);
        // 실패하면 한 번 더 (첫 테스트: 모델 준비 전 실패 → 같은 임시 답장 3연속)
        const text = await turn()
          .catch(async (e) => {
            stats.lastError = String(e?.message ?? e);
            if (eng === mockEngine) throw e;
            await wait(1500);
            return turn();
          })
          .then((r) => {
            saveMood(logTurn(moodLogs, r.momentum, t0)); // 감정 흐름 기록 (화면엔 표시 안 함)
            const usedIds = recalled.filter((m) => usedIn(m, r.text)).map((m) => m.id); // 꺼낸 기억이 답장에 쓰였는지 (회상 효과)
            markRecall(recalled.map((m) => m.id), usedIds).catch(() => {});
            stats.ctx = `${r.plan.used}/${r.plan.budget}tok${r.plan.dropped ? ` -${r.plan.dropped}` : ''}`;
            const judged = (stats.judgeCount ?? 0) > judgesBefore;
            addTrace({
              ts: t0, lang: l, need: r.momentum.need, source: r.momentum.source, stance: r.strategy.stance, directives: r.strategy.directives, move: r.strategy.move,
              judged, judgeMs: judged ? stats.judgeMs : undefined, promptTokens: stats.promptTokens, promptMs: stats.promptMs,
              tokPerSec: stats.tokPerSec, predicted: stats.predicted, ctx: stats.ctx, turnMs: Date.now() - t0,
              tier, ...(recalled.length ? { recall: `${usedIds.length}/${recalled.length}` } : {}), ...(r.loop ? { loop: r.loop } : {}),
            });
            return r.text;
          })
          .catch(async (e) => {
            stats.lastError = String(e?.message ?? e); // 설정 > AI 모델에 표시
            addTrace({ ts: t0, lang: l, need: '', source: '', stance: '', directives: [], judged: false, turnMs: Date.now() - t0, error: stats.lastError });
            if (eng === mockEngine) return finalizeReply(userText, await mockEngine.reply(history, l, ty), l);
            // 모델이 두 번 실패: 같은 임시 문구를 반복하지 않고 솔직하게 한 번만 (진단 6차: "응응 듣고 있어" 5연속 → "왜 똑같은 반응..?")
            const recent = history.slice(-8).map((m) => m.text);
            return recent.some((t) => t.length > 3 && failLine[l].includes(t)) ? '' : failLine[l];
          });
        clearTimeout(typingTimer);
        if (!lead && lastUserId(msgsRef.current) !== target && regen < 2) {
          regen++; // 생성하는 사이 그녀가 더 보냄 → 이 답은 버리고 전부 읽고 다시
          setTyping(false);
          continue;
        }
        regen = 0;
        answered.current = target;
        if (!lead) await paced(remainingThink(pre, Date.now() - t0)); // 생성 시간은 고민 시간에서 차감
        setTyping(false);
        await sendBursts(lead ? withoutLead(text, lead) : text, userText);
        const first = msgsRef.current.find((m) => m.sender === 'bf' && m.ts > sentAt);
        if (first) patchLastTrace({ firstBubbleMs: first.ts - sentAt });
      }
    } finally {
      busy.current = false;
      endKeepAlive();
    }
    deliverDue(); // 답장 중에 안부 시각이 지났으면 이어서
  }, [sendBursts, commit, deliverDue, push]);

  // 복원 + 선톡 (설정 로드 후 1회)
  useEffect(() => {
    if (!ready) return;
    loadMsgs().then(async (saved) => {
      favs.current = await loadFavorites();
      lessons.current = await loadLessons();
      setPersonalShots(shotsByLang(favs.current));
      restored.current = true;
      commit(saved);
      answered.current = lastUserId(saved); // 복원된 대화는 이미 답한 것으로 간주
      if (await deliverDue()) return respond(); // 일정 안부가 있으면 시간대 선톡 대신
      busy.current = true;
      const celebrated = await celebrate().finally(() => (busy.current = false));
      if (celebrated) return respond();
      if (!opts.current.userName.trim() && !opts.current.askedName) {
        // 이름을 모르면 한 번 묻기 (그녀의 다음 메시지에서 send()가 이름을 꺼냄). 설정에서도 입력 가능
        busy.current = true;
        await wait(700);
        await sendBursts(askName[opts.current.lang].join('\n'));
        opts.current.patch({ askedName: true });
        busy.current = false;
        return respond();
      }
      const last = saved[saved.length - 1];
      if (last && Date.now() - last.ts <= SILENCE_MS) return;
      busy.current = true;
      await wait(700);
      if (!(await askOpenThread())) await sendBursts(firstTalk[timeSlot()][opts.current.lang].join('\n'));
      busy.current = false;
      respond(); // 선톡 중 보낸 메시지가 있으면 답장
    });
  }, [ready, sendBursts, respond, commit, deliverDue, askOpenThread, celebrate]);

  // 기억 돌아보기 (답장 중이면 건너뜀, 돌아보기 중 답장이 오면 llm.ts가 중단시킴)
  const reflect = useCallback(() => {
    const { engine: eng, lang: l, type: ty, name: n } = opts.current;
    if (busy.current || !eng.structured) return;
    reflectPending(eng, msgsRef.current, l, ty, n).catch(() => {});
  }, []);

  // 앱으로 돌아올 때(알림 탭 포함) 밀린 안부 확인, 앱을 떠날 때 기억 돌아보기 시도
  useEffect(() => {
    if (!ready) return;
    let unloadTimer: ReturnType<typeof setTimeout> | undefined;
    const sub = AppState.addEventListener('change', (s) => {
      clearTimeout(unloadTimer);
      if (s === 'active') {
        clearChatNotification(); // 앱을 열면 답장 알림 정리
        deliverDue();
      } else if (s === 'background') {
        reflect();
        // 오래 안 쓰면 모델을 내려 메모리·배터리 절약 (다시 열면 첫 답장 때 약 8초 로드)
        unloadTimer = setTimeout(() => !busy.current && unloadLlm().catch(() => {}), UNLOAD_AFTER_MS);
      }
    });
    return () => {
      clearTimeout(unloadTimer);
      sub.remove();
    };
  }, [ready, deliverDue, reflect]);

  // 대화가 멈추면 (앱 켜둔 채) 기억 돌아보기
  useEffect(() => {
    if (!ready || typing) return;
    const timer = setTimeout(reflect, IDLE_REFLECT_MS);
    return () => clearTimeout(timer);
  }, [ready, msgs, typing, reflect]);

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

  // 저장은 묶어서 (말풍선마다 대화 전체를 암호화·쓰기하지 않게)
  useEffect(() => {
    if (!restored.current) return;
    const t = setTimeout(() => saveMsgs(msgs), 800);
    return () => clearTimeout(t);
  }, [msgs]);

  const send = (text: string) => {
    const t = text.trim();
    if (!t) return;
    // 이름 묻기 바로 다음 말이면 부를 이름으로 저장 → 이 답장부터 이름으로 부름 (system 프롬프트, useSettings)
    // 바로 다음만: 진단 1006-1725 — "❤️" 뒤에 보낸 "이제 일어났으려나?"가 이름으로 저장됨
    const prev = msgsRef.current[msgsRef.current.length - 1];
    if (!opts.current.userName.trim() && prev?.sender === 'bf' && Object.values(askName).some((q) => q[q.length - 1] === prev.text)) {
      const n = extractCallName(t);
      if (n) opts.current.patch({ userName: n });
    }
    // 직전이 남친 답장이면 그 답장에 대한 불만인지 보고 기억 (동문서답·회피·질문 과다… → 다음 판단 단서)
    if (prev?.sender === 'bf') {
      const next = learn(lessons.current, t, Date.now());
      if (next !== lessons.current) saveLessons((lessons.current = next));
    }
    push({ id: uid(), sender: 'me', text: t, ts: Date.now() });
    lastKey.current = 0; // 보냈으면 이 메시지 입력은 끝 — 다시 입력을 시작할 때만 기다림
    respond();
    const { name: n, lang: l } = opts.current;
    registerFromMessage(t, n, l).catch(() => {}); // 일정이면 안부 예약
    ensureNotifPermission().catch(() => {}); // 답장 알림 권한 (처음 한 번)
    loadRelationship().then((r) => {
      if (r.since == null) return saveRelationship({ ...r, since: Date.now() }); // 첫 대화 = 1일째
    });
  };

  // 남친 답장 길게 누르기 → ♡ 토글. ♡ 답장은 개인 예시 대화가 되어 말투가 그녀 취향을 닮아감
  // useCallback: 말풍선(memo)이 매 렌더마다 다시 그려지지 않게 — 긴 대화 스크롤 버벅임 (진단 6차)
  const toggleLike = useCallback((id: string) => {
    const m = msgsRef.current.find((x) => x.id === id);
    if (!m || m.sender !== 'bf') return;
    commit(msgsRef.current.map((x) => (x.id === id ? { ...x, liked: !x.liked } : x)));
    favs.current = toggleFavorite(favs.current, msgsRef.current, id, opts.current.lang);
    setPersonalShots(shotsByLang(favs.current));
    saveFavorites(favs.current);
  }, [commit]);

  const clear = () => {
    commit([]);
    clearFollowups();
    clearMemory(); // 대화를 지우면 기억·♡ 예시·감정 기록·기념일도 함께 삭제
    favs.current = [];
    setPersonalShots({});
    saveFavorites([]);
    saveMood([]);
    clearTrace();
    saveRelationship({ since: null, celebrated: [] });
    lessons.current = {};
    saveLessons({});
    saveCalendar([]); // 캘린더 직접 기록도 함께 (자동 일정은 clearFollowups)
  };

  // 그녀가 입력 중이면 '입력 중…'을 숨김. 단 답장을 준비 중이면 한 번 이어 치는 동안 1~2초만 잠깐 보였다 사라짐
  // — 하려던 말을 멈추고 그녀 말을 기다리는 사람처럼 (사용자 결정). 다 보내고 4초 뒤 원래대로 표시·전송
  const compose = () => {
    const now = Date.now();
    if (now - lastKey.current >= COMPOSE_HOLD_MS) peeked.current = false; // 새로 입력 시작 (보낸 뒤 첫 키 포함)
    lastKey.current = now;
    if (busy.current && !peeked.current) {
      peeked.current = true;
      const ms = 1000 + Math.random() * 1000;
      peekUntil.current = now + ms;
      setTyping(true);
      setTimeout(() => composing() && setTyping(false), ms);
      return;
    }
    hideUnlessPeek();
  };

  return { msgs, typing, send, clear, toggleLike, compose };
}
