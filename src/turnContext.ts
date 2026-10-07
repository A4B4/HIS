// 답장 한 턴의 맥락 모으기: 관련 기억·감정 흐름·말투·오늘/내일 일정·세션 브리핑·기기 티어.
// 저장소 읽기(파일마다 복호화)·배터리·임베딩을 동시에 — 예전엔 하나씩 기다려 생성 시작이 늦어짐
import type { Engine } from './engine';
import type { Lang } from './i18n';
import type { Msg } from './logic';
import { getPerf } from './llm';
import { refreshTier } from './device';
import { TIER_LIMITS } from './agent/DeviceTier';
import { contextCandidates } from './agent/ContextBudget';
import { sessionBrief } from './agent/SessionBrief';
import { agendaLine } from './calendar';
import { moodPattern } from './mood';
import { styleNote } from './style';
import { eventName, listFollowups } from './proactive';
import { loadCalendar, loadMood, loadRelationship } from './storage';
import { loadMemory, loadVectors } from './memory/store';
import { ABOUT_HER, recallAboutHer, recallMemories } from './memory/logic';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function gatherTurnContext(eng: Engine, history: Msg[], userText: string, lang: Lang, now: number) {
  // 의미 검색은 임베딩 모델이 있을 때만, 3초 넘으면 없이
  const query = eng.embed ? Promise.race([eng.embed(userText, 'query').catch(() => null), wait(3000).then(() => null)]) : null;
  const [moodLogs, store, notes, followups, rel, tier, q] = await Promise.all([loadMood(), loadMemory(), loadCalendar(), listFollowups(), loadRelationship(), refreshTier(), query]);
  const sem = q ? { q, vecs: await loadVectors() } : undefined;
  // 그녀가 자기에 대해 물으면 단어가 안 겹쳐도 그동안 알게 된 그녀를 꺼냄 (최대 5개)
  const recalled = ABOUT_HER.test(userText) ? recallAboutHer(store, now) : recallMemories(store, userText, now, 3, sem);
  // 맥락 후보(우선순위): 관련 기억 > 흐름 > 말투 → 실측 속도 예산 안에서 runTurn이 선택 (위기 땐 제외)
  const context = contextCandidates(recalled, moodPattern(moodLogs, now), styleNote(history, lang), lang);
  // 캘린더의 오늘·내일 일정(남친이 알고 챙김) + 오랜만에(3시간+) 말을 걸면 그 턴에 한 번: 우리 노트 + 지난 대화
  const today = agendaLine({ notes, followups, memories: [], mood: [], since: null }, now, lang, (f) => eventName(f, lang));
  const agenda = [today, sessionBrief(history, store, rel.since, now)].filter(Boolean).join('\n');
  // 기기 티어: 뜨겁거나 배터리 부족이면 맥락 예산을 줄임 (답장 길이는 llm.ts가 같은 티어로)
  const pf = getPerf();
  const perf = { ...pf, promptTps: pf.promptTps * TIER_LIMITS[tier].budget };
  return { moodLogs, recalled, context, agenda, tier, perf };
}
