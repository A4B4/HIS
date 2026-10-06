// 말풍선 분할·연타 로직. 순수 함수 → 테스트 용이.

export type Sender = 'me' | 'bf';
export interface Msg {
  id: string;
  sender: Sender;
  text: string;
  ts: number;
  read?: boolean;
  liked?: boolean; // 그녀가 길게 눌러 ♡ 표시한 남친 답장
  proactive?: boolean; // 남친이 먼저 보낸 말(선톡·안부) — ♡ 예시에서 제외
  image?: string; // 그녀가 보낸 사진 (앱 폴더 안 파일 경로, src/photos.ts) — text는 함께 쓴 말(없으면 '')
}

const MAX_BUBBLE = 70; // 이보다 긴 문장만 쉼표에서 나눔 (문장 중간을 띄어쓰기로 자르지 않음 — 실사용 "너처럼 꾸준히 / 하는 거 보면")

const DECOR_ONLY = /^[\p{Extended_Pictographic}‍️\sㅎㅋㅠㅜ~!.…]+$/u;
// 문장 끝 물음표 (뒤에 이모지·ㅎㅎ가 붙어도) — "질문으로 끝났나" 판단용 (TopicTracker·guard)
export const endsWithQuestion = (t: string) => /[?？][\s\p{Extended_Pictographic}‍️ㅎㅋ~]*$/u.test(t.trim());

// 문장 경계(. ! ? … ~ 줄바꿈, CJK 구두점)로 자른 뒤 짧은 조각은 합침.
export function splitIntoBubbles(text: string): string[] {
  const parts = text
    .replace(/\r/g, '')
    .split(/(?<=[.!?…~。！？\n])(?![.!?…~。！？])\s*/u) // 연속 문장부호(!!, ?!)는 한 덩어리
    .map((s) => s.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    // 이모지·ㅎㅎ만 있는 조각은 앞 말풍선 끝에 붙임 (진단 6차: 답을 다 보낸 뒤 "😊"만 따로 와서 거슬림)
    if (last && DECOR_ONLY.test(p)) out[out.length - 1] = `${last} ${p}`;
    else if (last && last.length + p.length + 1 <= 14) out[out.length - 1] = `${last} ${p}`;
    else if (p.length > MAX_BUBBLE) out.push(...hardWrap(p));
    else out.push(p);
  }
  return (out.length ? out : [text.trim()]).map(softEnd);
}

// 말풍선 끝 마침표 하나는 뗀다 (카톡에선 "대단하다." 보다 "대단하다"가 자연스럽고 덜 딱딱함, 진단 5차 43개 중 27개가 마침표로 끝남). "..."·"!"는 유지
export const softEnd = (s: string) => s.replace(/(?<![.])[.。]$/u, '');

function hardWrap(s: string): string[] {
  const words = s.split(/(,\s*|、)/u); // 쉼표에서만 (쉼표 없으면 한 말풍선)
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + w).trim().length > MAX_BUBBLE && cur.trim()) {
      out.push(cur.trim());
      cur = w;
    } else cur += w;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// 같은 발신자·같은 분(minute)이면 시간 표시는 마지막 말풍선에만.
export function showTime(list: Msg[], i: number): boolean {
  const a = list[i];
  const b = list[i + 1];
  if (!b) return true;
  return b.sender !== a.sender || minuteKey(b.ts) !== minuteKey(a.ts);
}

// 연속 말풍선 첫 개만 아바타/이름.
export function isFirstInGroup(list: Msg[], i: number): boolean {
  const p = list[i - 1];
  return !p || p.sender !== list[i].sender || minuteKey(p.ts) !== minuteKey(list[i].ts);
}

export function needsDateDivider(list: Msg[], i: number): boolean {
  const p = list[i - 1];
  return !p || dayKey(p.ts) !== dayKey(list[i].ts);
}

const minuteKey = (t: number) => Math.floor(t / 60000);
const dayKey = (t: number) => new Date(t).toDateString();

// 시간 인지 선톡: 현재 시각 → 상황 키.
export type TimeSlot = 'morning' | 'lunch' | 'evening' | 'night' | 'lateNight';
export function timeSlot(d = new Date()): TimeSlot {
  const h = d.getHours();
  if (h >= 6 && h < 11) return 'morning';
  if (h >= 11 && h < 14) return 'lunch';
  if (h >= 14 && h < 21) return 'evening';
  if (h >= 21 || h < 1) return 'night';
  return 'lateNight';
}

// 아직 답하지 않은 그녀의 메시지 전부 (답장 말풍선이 그녀 메시지 뒤에 끼어들어도 놓치지 않게)
// 실사용 버그: 답장 전송 중 그녀가 보낸 메시지 → 목록 끝이 남친 말풍선 → 빈 문자열로 판단·답장
export function unansweredText(list: Msg[], answeredId?: string): string {
  const from = answeredId ? list.findIndex((m) => m.id === answeredId) + 1 : 0;
  return list
    .slice(from)
    .filter((m) => m.sender === 'me')
    .map((m) => m.text)
    .join('\n');
}
