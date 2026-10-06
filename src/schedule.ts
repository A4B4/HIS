// 대화 속 일정 인지 (순수 함수, 규칙 기반 ko/en/ja).
// "내일 오후 3시 면접" → 면접 시작·예상 종료·안부 시각 계산. LLM 호출 없이 즉시·결정적으로 동작.
// 일정 단어 + (날짜 또는 시각)이 함께 있을 때만 인지. 이미 끝난 일("면접 봤어")은 무시.

export type EventKind = 'interview' | 'presentation' | 'exam' | 'meeting' | 'hospital' | 'custom'; // custom = 캘린더에 직접 넣은 일정

export interface ScheduledEvent {
  kind: EventKind;
  start: number; // epoch ms
  end: number;
  followAt: number; // 안부 톡 보낼 시각
  timeKnown: boolean; // 시각까지 말했는지 (아니면 그날 저녁 안부)
  source: string; // 원문 (프롬프트 맥락용, 기기 밖으로 나가지 않음)
}

const KINDS: [EventKind, RegExp, number][] = [
  // [종류, 키워드, 예상 소요(분)]
  ['interview', /면접|interview|面接/i, 60],
  ['presentation', /발표|프레젠테이션|presentation|pitch|プレゼン|発表/i, 60],
  ['exam', /시험|exam|midterm|final test|試験|テスト/i, 120],
  ['meeting', /회의|미팅|meeting|会議|ミーティング/i, 60],
  ['hospital', /병원|진료|검진|치과|doctor|dentist|hospital|checkup|病院|歯医者|健診/i, 60],
];

const PAST = /봤어|봤다|했어|했다|끝났|끝냈|망쳤|붙었|떨어졌|went|was|did|had my|finished|bombed|passed|failed|終わった|受けた|した(?!い)|でした/i;
const FOLLOW_DELAY_MIN = 20; // 끝나고 20분 뒤 안부
const QUIET_START = 23; // 23시~8시는 보내지 않음
const QUIET_END = 8;

const DOW_KO = ['일', '월', '화', '수', '목', '금', '토'];
const DOW_EN = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DOW_JA = ['日', '月', '火', '水', '木', '金', '土'];

// 날짜(자정 기준) 해석. 없으면 null.
function parseDay(text: string, now: Date): Date | null {
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const add = (d: number) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + d);
  if (/글피/.test(text)) return add(3);
  if (/모레|day after tomorrow|明後日|あさって/i.test(text)) return add(2);
  if (/내일|tomorrow|明日|あした/i.test(text)) return add(1);
  if (/오늘|today|tonight|今日|きょう/i.test(text)) return add(0);

  const md = /(\d{1,2})월\s?(\d{1,2})일|(\d{1,2})月(\d{1,2})日|(\d{1,2})\/(\d{1,2})(?!\d)/.exec(text);
  if (md) {
    const m = Number(md[1] ?? md[3] ?? md[5]) - 1;
    const d = Number(md[2] ?? md[4] ?? md[6]);
    let dt = new Date(base.getFullYear(), m, d);
    if (dt < base) dt = new Date(base.getFullYear() + 1, m, d);
    return dt;
  }

  const next = /다음\s?주|next week|来週/i.test(text);
  const dowKo = /([일월화수목금토])요일/.exec(text);
  const dowEn = /\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*day\b/i.exec(text);
  const dowJa = /([日月火水木金土])曜/.exec(text);
  const dow = dowKo
    ? DOW_KO.indexOf(dowKo[1])
    : dowEn
      ? DOW_EN.indexOf(dowEn[1].toLowerCase())
      : dowJa
        ? DOW_JA.indexOf(dowJa[1])
        : -1;
  if (dow >= 0) {
    if (!next) return add((dow - base.getDay() + 7) % 7); // 이번 주 해당 요일 (오늘 포함)
    const toNextMonday = (8 - base.getDay()) % 7 || 7; // 다음 주 월요일까지
    return add(toNextMonday + ((dow + 6) % 7));
  }
  return null;
}

// 시각(시·분) 해석. 없으면 null.
function parseTime(text: string): { h: number; m: number } | null {
  // 15:30 / 3:30 pm
  let r = /(\d{1,2}):(\d{2})\s*(am|pm)?/i.exec(text);
  if (r) return fix(Number(r[1]), Number(r[2]), r[3]?.toLowerCase() === 'pm' ? 'pm' : r[3] ? 'am' : undefined);
  // 3pm / 3 pm
  r = /\b(\d{1,2})\s*(am|pm)\b/i.exec(text);
  if (r) return fix(Number(r[1]), 0, r[2].toLowerCase() as 'am' | 'pm');
  // 오후 3시 반 / 午後3時半 / 3시 20분
  r = /(오전|오후|아침|점심|저녁|밤|새벽|午前|午後|朝|夜)?\s*(\d{1,2})\s*(?:시|時)\s*(반|半|(\d{1,2})\s*(?:분|分))?/.exec(text);
  if (r) {
    const mer = r[1];
    const pm = mer && /오후|저녁|밤|午後|夜/.test(mer) ? 'pm' : mer && /오전|아침|새벽|午前|朝/.test(mer) ? 'am' : mer === '점심' ? 'pm' : undefined;
    const min = r[3] === '반' || r[3] === '半' ? 30 : r[4] ? Number(r[4]) : 0;
    return fix(Number(r[2]), min, pm);
  }
  return null;
}

// 오전/오후 표시가 없으면 1~6시는 오후, 7~11시는 오전으로 추정 (일정 맥락)
function fix(h: number, m: number, mer?: 'am' | 'pm'): { h: number; m: number } | null {
  if (h > 23 || m > 59) return null;
  if (mer === 'pm' && h < 12) h += 12;
  else if (mer === 'am' && h === 12) h = 0;
  else if (!mer && h >= 1 && h <= 6) h += 12;
  return { h, m };
}

function avoidQuiet(t: number): number {
  const d = new Date(t);
  const h = d.getHours();
  if (h >= QUIET_START) return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, QUIET_END, 30).getTime();
  if (h < QUIET_END) return new Date(d.getFullYear(), d.getMonth(), d.getDate(), QUIET_END, 30).getTime();
  return t;
}

export function extractEvent(text: string, now: Date = new Date()): ScheduledEvent | null {
  const kind = KINDS.find(([, re]) => re.test(text));
  if (!kind || PAST.test(text)) return null;
  const [k, , minutes] = kind;
  const day = parseDay(text, now);
  const time = parseTime(text);
  if (!day && !time) return null;

  let start: Date;
  if (time) {
    const d = day ?? new Date(now.getFullYear(), now.getMonth(), now.getDate());
    start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), time.h, time.m);
    if (!day && start.getTime() <= now.getTime()) start = new Date(start.getTime() + 86_400_000); // 이미 지난 시각이면 내일
  } else {
    start = new Date(day!.getFullYear(), day!.getMonth(), day!.getDate(), 9, 0); // 시각 모름 → 오전 시작 가정
  }
  const end = start.getTime() + minutes * 60_000;
  const followAt = time
    ? avoidQuiet(end + FOLLOW_DELAY_MIN * 60_000)
    : new Date(start.getFullYear(), start.getMonth(), start.getDate(), 18, 30).getTime(); // 그날 저녁 안부
  if (followAt <= now.getTime()) return null;
  return { kind: k, start: start.getTime(), end, followAt, timeKnown: Boolean(time), source: text.slice(0, 200) };
}

// 그녀가 캘린더에 직접 넣은 일정 → 같은 안부 흐름 (끝나고 20분 뒤, 시각 모르면 그날 저녁). 지난 일정이면 null
export function manualEvent(date: Date, time: { h: number; m: number } | null, title: string, now: Date = new Date()): ScheduledEvent | null {
  const start = time
    ? new Date(date.getFullYear(), date.getMonth(), date.getDate(), time.h, time.m)
    : new Date(date.getFullYear(), date.getMonth(), date.getDate(), 9, 0);
  const end = start.getTime() + 60 * 60_000;
  const followAt = time ? avoidQuiet(end + FOLLOW_DELAY_MIN * 60_000) : new Date(date.getFullYear(), date.getMonth(), date.getDate(), 18, 30).getTime();
  if (followAt <= now.getTime()) return null;
  return { kind: 'custom', start: start.getTime(), end, followAt, timeKnown: Boolean(time), source: title.slice(0, 200) };
}

// 같은 일정 중복 방지: 같은 종류이고 시작 시각이 3시간 이내면 같은 일정으로 본다.
export function sameEvent(a: ScheduledEvent, b: ScheduledEvent): boolean {
  return a.kind === b.kind && Math.abs(a.start - b.start) < 3 * 3_600_000;
}
