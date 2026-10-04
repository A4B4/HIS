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

// 항상 같은 핵심 system 프롬프트 (상황별 지침은 agent/CognitiveRegulator가 마지막 턴에 주입)
export function systemPrompt(lang: Lang, type: MbtiType, name = ''): string {
  const n = name ? { ko: `이름: ${name}.`, en: `Your name: ${name}.`, ja: `名前: ${name}。` }[lang] : '';
  return [base[lang], types[type].prompt[lang], n].filter(Boolean).join('\n');
}

// 선톡 템플릿(LLM 미로딩 시 폴백).
export const firstTalk: Record<TimeSlot, Record<Lang, string[]>> = {
  morning: {
    ko: ['잘 잤어?', '오늘도 화이팅하자 내가 응원할게'],
    en: ['Morning, did you sleep well?', "You've got this today. I'm cheering for you"],
    ja: ['おはよう、よく眠れた？', '今日も応援してるよ'],
  },
  lunch: {
    ko: ['점심은 먹었어?', '굶지 말고 꼭 챙겨 먹어'],
    en: ['Did you have lunch?', "Don't skip meals, okay?"],
    ja: ['お昼ちゃんと食べた？', '抜いちゃだめだよ'],
  },
  evening: {
    ko: ['오늘 하루 어땠어?', '힘든 일 있었으면 다 말해줘'],
    en: ['How was your day?', 'Tell me everything, even the hard parts'],
    ja: ['今日どうだった？', 'しんどいことあったら全部話して'],
  },
  night: {
    ko: ['아직 안 자?', '자기 전에 너랑 얘기하고 싶었어'],
    en: ['Still up?', 'I wanted to talk to you before bed'],
    ja: ['まだ起きてる？', '寝る前に少し話したいな'],
  },
  lateNight: {
    ko: ['이 시간까지 안 자고 뭐해', '무슨 일 있는 거 아니지?'],
    en: ["Why are you up so late?", 'Is everything okay?'],
    ja: ['こんな時間までどうしたの', '何かあった？'],
  },
};
