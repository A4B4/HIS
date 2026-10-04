// 화면 문구 다국어(한·영·일). 시스템 언어 자동 감지.
import { getLocales } from 'expo-localization';

export type Lang = 'ko' | 'en' | 'ja';

const dict = {
  ko: {
    placeholder: '메시지 입력',
    read: '읽음',
    typing: '입력 중',
    online: '지금 접속 중',
    personality: '성격',
    am: '오전',
    pm: '오후',
    onDevice: '모든 대화는 이 기기에만 저장돼요',
  },
  en: {
    placeholder: 'Message',
    read: 'Read',
    typing: 'typing',
    online: 'Online now',
    personality: 'Personality',
    am: 'AM',
    pm: 'PM',
    onDevice: 'Chats stay on this device only',
  },
  ja: {
    placeholder: 'メッセージを入力',
    read: '既読',
    typing: '入力中',
    online: 'オンライン',
    personality: '性格',
    am: '午前',
    pm: '午後',
    onDevice: 'トークはこの端末だけに保存されます',
  },
} as const;

export type Key = keyof typeof dict.ko;

export function detectLang(): Lang {
  const code = getLocales()[0]?.languageCode ?? 'en';
  return code === 'ko' || code === 'ja' ? code : 'en';
}

export const t = (lang: Lang, k: Key) => dict[lang][k];

export function fmtTime(lang: Lang, ts: number): string {
  const d = new Date(ts);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  if (lang === 'en') return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
  return `${h < 12 ? t(lang, 'am') : t(lang, 'pm')} ${h % 12 || 12}:${m}`;
}

export function fmtDate(lang: Lang, ts: number): string {
  const loc = { ko: 'ko-KR', en: 'en-US', ja: 'ja-JP' }[lang];
  return new Date(ts).toLocaleDateString(loc, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  });
}
