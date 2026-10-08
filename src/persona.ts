// F(공감) 기본 + MBTI F계열 8종. 프롬프트 원본은 prompts.json (오디션 run.py와 공유).
import type { Lang } from './i18n';
import type { TimeSlot } from './logic';
import prompts from './prompts.json';

export const MBTI_TYPES = ['ENFJ', 'ENFP', 'ESFJ', 'ESFP', 'INFJ', 'INFP', 'ISFJ', 'ISFP'] as const;
export type MbtiType = (typeof MBTI_TYPES)[number];
export const DEFAULT_TYPE: MbtiType = 'ENFJ';
// 이름 미설정 시 언어별 기본 남친 이름
export const DEFAULT_NAMES: Record<Lang, string> = { ko: '하준', en: 'Ethan', ja: '湊' };

interface TypeInfo {
  tag: Record<Lang, string>; // 설정 화면 한 줄 설명
  prompt: Record<Lang, string>; // 시스템 프롬프트용
}

const base: Record<Lang, string> = prompts.base;
export const types: Record<MbtiType, TypeInfo> = prompts.types;
// 말투 예시 대화 [user, assistant]. system 다음 메시지로 삽입.
export const fewShot: Record<Lang, string[][]> = prompts.fewshot;

// 개인 예시: 그녀가 ♡ 표시한 답장 (최근 2개). 공통 예시 뒤에 붙여, ♡가 바뀔 때만 프롬프트 앞부분이 바뀐다.
// 답장·판단·기억 돌아보기·예열이 모두 shotsFor()를 써서 캐시 앞부분이 같게 유지됨.
export const PERSONAL_SHOTS = 2;
let personal: Partial<Record<Lang, string[][]>> = {};
export function setPersonalShots(p: Partial<Record<Lang, string[][]>>) {
  personal = p;
}
export function shotsFor(lang: Lang): string[][] {
  return [...fewShot[lang], ...(personal[lang] ?? []).slice(-PERSONAL_SHOTS)];
}

// 그녀 이름 (설정·첫 대화에서 받음). shotsFor처럼 모듈 값 → 답장·판단·돌아보기·예열이 모두 같은 system을 씀
let herName = '';
export function setHerName(n: string) {
  herName = n.trim();
}

// 그녀를 부르는 말 ("지은", "지은아") — 답장 첫마디로 반복돼도 괜찮은 것 (LoopDetector 예외)
export const herCalls = () => (herName ? [herName, koCall(herName).voc] : []);

// 한국어 부르는 꼴: 받침 있으면 "지은아"/"지은이", 없으면 "수아야"/"수아". 4B 모델이 조사를 자주 틀려 코드로 계산
export function koCall(name: string): { voc: string; subj: string } {
  const c = name.charCodeAt(name.length - 1) - 0xac00;
  if (c < 0 || c > 11171) return { voc: name, subj: name }; // 한글 음절로 안 끝남 (Jenny 등)
  return c % 28 ? { voc: `${name}아`, subj: `${name}이` } : { voc: `${name}야`, subj: name };
}

// 항상 같은 핵심 system 프롬프트 (상황별 지침은 agent/CognitiveRegulator가 마지막 턴에 주입)
export function systemPrompt(lang: Lang, type: MbtiType, name = ''): string {
  const n = name ? { ko: `이름: ${name}.`, en: `Your name: ${name}.`, ja: `名前: ${name}。` }[lang] : '';
  const k = koCall(herName);
  let her = herName ? (prompts.her_name as Record<Lang, string>)[lang].replace(/\{name\}/g, herName).replace('{voc}', k.voc).replace('{subj}', k.subj) : '';
  if (herName === '자기') her = her.replace(/\s*"자기"는 가끔만\.$/, ''); // 이름 대신 '자기'를 골랐으면 "가끔만"과 충돌 (실기기: 한 번도 안 부름)
  return [base[lang], types[type].prompt[lang], n, her, needTable(lang), planRules].filter(Boolean).join('\n');
}

// 욕구별 대응법 — 모델이 판단 한 줄(PLAN)로 욕구를 고른 뒤 따르는 표. system에 고정 → KV 캐시라 매 턴 비용 없음 (v10 자율 판단)
const needTable = (lang: Lang) =>
  [(prompts.need_table_label as Record<Lang, string>)[lang], ...prompts.need_order.map((n) => `- ${n}: ${(prompts.stances as Record<string, Record<Lang, string>>)[n][lang]}`)].join('\n');

// 판단 한 줄(PLAN) 규칙도 system(캐시)에 — 판단 블록에 두면 매 턴 ~180토큰을 새로 계산 (진단 1008: 프롬프트 20~28tok/s → 턴마다 6~9초)
// 판단 블록엔 형식 한 줄 + 규칙 단서만 (CognitiveRegulator.selfPlanNote)
const planRules = prompts.plan_rules.replace('{needs}', prompts.need_order.join('|'));

// 이름 부르기 박자: 최근 남친 말풍선 6개에 이름이 없으면 이번 답장에서 부르게 (4B는 system의 '자주 불러'를 거의 안 지킴 — 진단 5차 25턴 0회)
export function callNameLine(lang: Lang, recentBf: string[]): string {
  if (!herName || recentBf.slice(-6).some((t) => t.includes(herName))) return '';
  return (prompts.call_name as Record<Lang, string>)[lang].replace('{voc}', koCall(herName).voc).replace('{name}', herName);
}

// 모델이 연속 실패했을 때 한 번만 (임시 문구 반복 대신 솔직하게)
export const failLine: Record<Lang, string> = {
  ko: '미안 ㅠㅠ 방금 잠깐 멍해졌나 봐. 한 번만 다시 말해줄래?',
  en: 'Sorry, I zoned out for a sec 🥺 Could you say that again?',
  ja: 'ごめん、今ちょっとぼーっとしてた🥺 もう一回言ってくれる？',
};

// 이름 묻기 (이름 미설정 시 한 번). 마지막 말풍선이 질문 — 그녀의 다음 메시지에서 이름을 꺼냄
export const askName: Record<Lang, string[]> = {
  ko: ['나 궁금한 거 있어', '너 뭐라고 불러주면 좋을까?'],
  en: ['Hey, can I ask you something?', 'What should I call you?'],
  ja: ['ねえ、聞きたいことがあるんだ', 'なんて呼んだらいい？'],
};

// 이름 묻기에 대한 답 → 부를 이름. 못 꺼내면 null (그녀가 다른 얘기를 하면 묻지 않고 넘어감 — 설정에서 입력 가능)
const NOT_NAME = /^(아무거나|몰라|글쎄|비밀|왜|싫어|안\s?알려|안녕|ㅎㅇ|whatever|anything|idk|why|secret|no|hi|hello|hey|なんでも|秘密|なんで|やだ|こんにちは)$/i;
export function extractCallName(text: string): string | null {
  if (/[?？]/.test(text)) return null; // 되묻는 말은 이름 아님
  const t = text
    .trim()
    .replace(/[\s.!?~…。！？、,ㅋㅎㅠㅜ^♡❤️😊]+$/u, '')
    .replace(/^(음+|그냥|난|나는|저는|call me|i'?m|i am|my name is|it'?s|just)\s+|^(내\s?이름은|私は|わたしは|名前は)\s*/i, '') // '난희' 같은 이름은 띄어쓰기 없으면 그대로
    .replace(/\s*이?라고(\s*(불러|해).*)?$|\s*으?로\s*(불러|해).*$|\s+(please|pls|plz)$/iu, '') // "지은이라고 불러주면 좋겠어" → 지은
    .replace(/(이?야|이?에요|예요|입니다)$/u, '')
    .replace(/\s*(って|と)(呼んで|よんで)\S*$|\s*で(いいよ|いい|大丈夫)$/u, '')
    .trim();
  const name = /[가-힣]이$/.test(t) && koCall(t.slice(0, -1)).subj === t ? t.slice(0, -1) : t; // "지은이" → 지은
  if (!name || [...name].length > 10 || name.split(/\s+/).length > 2 || !/^[\p{L}\s]+$/u.test(name) || NOT_NAME.test(name)) return null;
  return name;
}

// 선톡 템플릿(LLM 미로딩 시 폴백).
// 날마다 돌려 씀 (진단 1008-1222: 이틀 연속 같은 "잘 잤어? / 오늘도 화이팅하자" — 화이팅 반복 지적에도 한몫)
export const firstTalk: Record<TimeSlot, Record<Lang, string[][]>> = {
  morning: {
    ko: [['잘 잤어?', '꿈에 나 나왔어? ㅎㅎ'], ['굿모닝 ☀️', '일어났어? 목소리 듣고 싶다'], ['일어났어?', '오늘 아침은 뭐 먹어?']],
    en: [['Morning, did you sleep well?', 'Was I in your dreams? 😊'], ['Good morning ☀️', 'Are you up yet?'], ['Hey, you up?', "What's for breakfast?"]],
    ja: [['おはよう、よく眠れた？', '夢に俺出てきた？笑'], ['おはよ☀️', 'もう起きた？'], ['起きた？', '朝ごはん何食べる？']],
  },
  lunch: {
    ko: [['점심은 먹었어?', '굶지 말고 꼭 챙겨 먹어'], ['점심 뭐 먹었어?', '맛있는 거 먹었으면 좋겠다 ㅎㅎ'], ['밥 먹을 시간이다', '오늘 메뉴 뭐야?']],
    en: [['Did you have lunch?', "Don't skip meals, okay?"], ['What did you have for lunch?', 'Hope it was something good 😊'], ["It's lunchtime", "What's on the menu today?"]],
    ja: [['お昼ちゃんと食べた？', '抜いちゃだめだよ'], ['お昼何食べた？', 'おいしいものだといいな'], ['お昼の時間だね', '今日のメニューは？']],
  },
  evening: {
    ko: [['오늘 하루 어땠어?', '힘든 일 있었으면 다 말해줘'], ['오늘 뭐 재밌는 일 있었어?', '네 얘기 듣고 싶어'], ['저녁은 먹었어?', '오늘 하루 얘기해줘 ㅎㅎ']],
    en: [['How was your day?', 'Tell me everything, even the hard parts'], ['Anything fun happen today?', 'I want to hear about it'], ['Had dinner yet?', 'Tell me about your day 😊']],
    ja: [['今日どうだった？', 'しんどいことあったら全部話して'], ['今日なにか楽しいことあった？', '話聞きたいな'], ['夜ごはん食べた？', '今日のこと聞かせて']],
  },
  night: {
    ko: [['아직 안 자?', '자기 전에 너랑 얘기하고 싶었어'], ['오늘도 수고 많았어', '자기 전에 잠깐 얘기할래?'], ['뭐 하고 있어?', '보고 싶어서 연락했어 ㅎㅎ']],
    en: [['Still up?', 'I wanted to talk to you before bed'], ['You did great today', 'Talk for a bit before bed?'], ['What are you up to?', 'Just missed you 😊']],
    ja: [['まだ起きてる？', '寝る前に少し話したいな'], ['今日もお疲れさま', '寝る前にちょっと話そ？'], ['何してる？', '会いたくなって連絡しちゃった']],
  },
  lateNight: {
    ko: [['이 시간까지 안 자고 뭐해', '무슨 일 있는 거 아니지?'], ['아직 깨어 있구나', '잠이 안 와?'], ['새벽인데 안 자?', '나랑 얘기하다 졸리면 자']],
    en: [["Why are you up so late?", 'Is everything okay?'], ["You're still awake", "Can't sleep?"], ["It's so late, you're not asleep?", "Talk to me till you're sleepy"]],
    ja: [['こんな時間までどうしたの', '何かあった？'], ['まだ起きてたんだ', '眠れない？'], ['深夜だよ、寝ないの？', '眠くなるまで話そ']],
  },
};
export const firstTalkFor = (slot: TimeSlot, lang: Lang, now = Date.now()) => {
  const v = firstTalk[slot][lang];
  return v[Math.floor(now / 86_400_000) % v.length];
};
