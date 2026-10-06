// 일정 인지 선톡: 대화에서 인지한 일정을 저장하고, 끝날 즈음 로컬 알림을 예약한다.
// 예약 안부 알림은 아직 답장이 생성되기 전이라 "새 메시지"만 (실제 안부 톡은 앱을 열면 대화창에 연타로 도착).
// 앱을 안 보는 동안 생성된 답장은 notifyReply로 메신저처럼 미리보기(설정에서 끌 수 있음, 보안 잠금화면에선 내용 숨김).
// 서버·네트워크 사용 없음 (기기 자체 알림 스케줄러).
import { Platform } from 'react-native';
import * as AsyncStorage from './kv';
import type { Lang } from './i18n';
import { t } from './i18n';
import { extractEvent, sameEvent, type EventKind, type ScheduledEvent } from './schedule';

export interface Followup {
  id: string;
  event: ScheduledEvent;
  notifId?: string;
  delivered: boolean;
}

const KEY = 'fbf.followups.v1';
const STALE_MS = 24 * 3_600_000; // 하루 넘게 지난 안부는 버림 (뜬금없는 톡 방지)
const native = Platform.OS === 'android' || Platform.OS === 'ios';

async function load(): Promise<Followup[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Followup[]) : [];
  } catch {
    return [];
  }
}

async function save(list: Followup[]) {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(list.slice(-50)));
  } catch {}
}

// ---------- 로컬 알림 ----------

type NotificationsModule = typeof import('expo-notifications');
let notif: NotificationsModule | null = null;

async function notifications(): Promise<NotificationsModule | null> {
  if (!native) return null;
  if (notif) return notif;
  const N = await import('expo-notifications');
  N.setNotificationHandler({
    // 앱을 보고 있을 때는 알림 대신 대화창에 바로 도착하므로 배너를 띄우지 않음
    handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
  if (Platform.OS === 'android') {
    // 잠금화면(보안 잠금)에선 내용 숨김 — 메신저 기본값과 같은 PRIVATE
    const lockscreenVisibility = N.AndroidNotificationVisibility.PRIVATE;
    await N.setNotificationChannelAsync('followup', { name: 'Messages', importance: N.AndroidImportance.HIGH, lockscreenVisibility });
    await N.setNotificationChannelAsync('chat', { name: 'Chat', importance: N.AndroidImportance.HIGH, lockscreenVisibility });
  }
  notif = N;
  return N;
}

async function scheduleNotification(f: Followup, name: string, lang: Lang): Promise<string | undefined> {
  const N = await notifications();
  if (!N) return;
  const perm = await N.getPermissionsAsync();
  if (!perm.granted && !(await N.requestPermissionsAsync()).granted) return;
  return N.scheduleNotificationAsync({
    content: { title: name, body: t(lang, 'newMessage'), data: { followupId: f.id } },
    trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: f.event.followAt, channelId: 'followup' },
  });
}

async function cancelNotification(id?: string) {
  const N = await notifications();
  if (N && id) await N.cancelScheduledNotificationAsync(id).catch(() => {});
}

// ---------- 답장 알림 (앱을 보고 있지 않을 때, 메신저처럼 미리보기) ----------
const CHAT_NOTIF_ID = 'his-chat'; // 같은 id로 덮어써서 알림이 쌓이지 않게 (최신 답장만)
let asked = false;

// 첫 메시지를 보낼 때(앱 화면 안) 한 번 권한 요청 — 백그라운드에선 권한 창을 띄울 수 없음
export async function ensureNotifPermission(): Promise<void> {
  if (asked) return;
  asked = true;
  const N = await notifications();
  if (N && !(await N.getPermissionsAsync()).granted) await N.requestPermissionsAsync().catch(() => {});
}

export function previewText(text: string, max = 120): string {
  const one = text.replace(/\s*\n\s*/g, ' ').trim();
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
}

export async function notifyReply(name: string, text: string, lang: Lang, preview: boolean): Promise<void> {
  const N = await notifications();
  if (!N || !(await N.getPermissionsAsync()).granted) return;
  await N.scheduleNotificationAsync({
    identifier: CHAT_NOTIF_ID,
    content: { title: name, body: preview ? previewText(text) : t(lang, 'newMessage') },
    trigger: { channelId: 'chat' },
  });
}

export async function clearChatNotification(): Promise<void> {
  const N = await notifications();
  if (N) await N.dismissNotificationAsync(CHAT_NOTIF_ID).catch(() => {});
}

// ---------- 공개 API ----------

// 사용자 메시지에서 일정을 인지하면 저장 + 알림 예약. 같은 일정을 다시 말하면 새 시각으로 교체.
export async function registerFromMessage(text: string, name: string, lang: Lang, now = new Date()): Promise<Followup | null> {
  const event = extractEvent(text, now);
  if (!event) return null;
  const list = await load();
  const dup = list.find((f) => !f.delivered && sameEvent(f.event, event));
  if (dup) await cancelNotification(dup.notifId);
  const f: Followup = { id: Math.random().toString(36).slice(2), event, delivered: false };
  f.notifId = await scheduleNotification(f, name, lang).catch(() => undefined);
  await save([...list.filter((x) => x !== dup), f]);
  return f;
}

// 지금 보내야 할 안부 (오래된 건 정리)
export async function dueFollowups(now = Date.now()): Promise<Followup[]> {
  const list = await load();
  const stale = list.filter((f) => !f.delivered && now - f.event.followAt > STALE_MS);
  if (stale.length) await save(list.map((f) => (stale.includes(f) ? { ...f, delivered: true } : f)));
  return list.filter((f) => !f.delivered && f.event.followAt <= now && now - f.event.followAt <= STALE_MS);
}

// 다음 안부 시각 (앱이 켜져 있는 동안 타이머용)
export async function nextFollowAt(): Promise<number | null> {
  const times = (await load()).filter((f) => !f.delivered).map((f) => f.event.followAt);
  return times.length ? Math.min(...times) : null;
}

export async function markDelivered(id: string) {
  const list = await load();
  const f = list.find((x) => x.id === id);
  if (f) await cancelNotification(f.notifId); // 앱에서 먼저 보냈으면 예약 알림 취소
  await save(list.map((x) => (x.id === id ? { ...x, delivered: true } : x)));
}

// 캘린더·판단 블록에 보일 일정 이름 ("면접", 직접 넣은 건 그 제목)
export const eventName = (f: Followup, lang: Lang) => (f.event.kind === 'custom' ? f.event.source : KIND_NAME[f.event.kind][lang]);

// 캘린더용: 안부 예약된 일정 목록 (자동 인식 + 직접 넣은 것)
export async function listFollowups(): Promise<Followup[]> {
  return load();
}

// 캘린더에서 직접 넣은 일정 → 안부 예약 (지난 일정이면 저장만 안 함)
export async function addFollowup(event: ScheduledEvent, name: string, lang: Lang): Promise<Followup> {
  const f: Followup = { id: Math.random().toString(36).slice(2), event, delivered: false };
  f.notifId = await scheduleNotification(f, name, lang).catch(() => undefined);
  await save([...(await load()), f]);
  return f;
}

// 캘린더에서 일정 지우기 → 예약 알림 취소 + 목록에서 제거 (잘못 인식된 일정 정정)
export async function removeFollowup(id: string) {
  const list = await load();
  const f = list.find((x) => x.id === id);
  if (f && !f.delivered) await cancelNotification(f.notifId);
  await save(list.filter((x) => x.id !== id));
}

export async function clearFollowups() {
  for (const f of await load()) if (!f.delivered) await cancelNotification(f.notifId);
  await save([]);
}

// ---------- 안부 톡 내용 ----------

const KIND_NAME: Record<EventKind, Record<Lang, string>> = {
  interview: { ko: '면접', en: 'interview', ja: '面接' },
  presentation: { ko: '발표', en: 'presentation', ja: 'プレゼン' },
  exam: { ko: '시험', en: 'exam', ja: '試験' },
  meeting: { ko: '회의', en: 'meeting', ja: '会議' },
  hospital: { ko: '병원 진료', en: 'doctor visit', ja: '病院' },
  custom: { ko: '일정', en: 'plans', ja: '予定' },
};

// LLM 맥락 주입용 상황 안내 (사용자 메시지가 아님을 명시). 프롬프트 v3.1 규칙은 system에 그대로 적용됨.
export function followupNote(e: ScheduledEvent, lang: Lang): string {
  const k = KIND_NAME[e.kind][lang];
  const src = e.source.replace(/"/g, "'");
  return {
    ko: `[상황 안내 — 그녀의 메시지가 아님] 그녀가 전에 "${src}"라고 말했던 ${k}이(가) 끝났을 시간이다. 네가 먼저 카톡을 보내는 상황이다. 결과를 캐묻지 말고, 수고했다고 말한 뒤 지금 기분을 먼저 물어봐. 2~3문장.`,
    en: `[Context — not a message from her] Her ${k} she mentioned earlier ("${src}") should be over by now. You are texting her first. Don't push for the result; tell her she did great and ask how she feels first. 2-3 sentences.`,
    ja: `[状況説明 — 彼女のメッセージではない] 彼女が前に「${src}」と言っていた${k}が終わった頃だ。あなたから先にLINEを送る場面。結果を問い詰めず、お疲れさまと伝えてから今の気持ちを先に聞いて。2〜3文。`,
  }[lang];
}

// 모델이 없을 때 쓰는 고정 안부 (2~3 말풍선으로 분할됨)
export function followupTemplate(e: ScheduledEvent, lang: Lang): string {
  const k = KIND_NAME[e.kind][lang];
  return {
    ko: `${k} 끝났어? 진짜 고생 많았어.\n결과는 천천히 얘기해도 돼. 지금 기분은 좀 어때?`,
    en: `Is your ${k} over? You did so well getting through it.\nNo need to talk about how it went yet. How are you feeling right now?`,
    ja: `${k}終わった？ほんとにお疲れさま。\n結果はゆっくりでいいよ。今の気分はどう？`,
  }[lang];
}
