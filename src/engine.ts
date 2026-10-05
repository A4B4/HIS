// 응답 엔진 인터페이스. 현재: 규칙 기반 목업(웹 프리뷰용).
// 출력은 App에서 guard.finalizeReply로 후처리(이모지 제한, 위기 안내).
import type { Lang } from './i18n';
import type { MbtiType } from './persona';
import type { Msg } from './logic';
import type { ChatMsg } from './messages';

export interface Engine {
  // note: 사용자 메시지가 아닌 상황 안내(예: 일정 끝난 뒤 먼저 안부). 목업은 무시함.
  // onText: 생성 중 누적 텍스트 (첫 문장 먼저 보내기용, 없으면 무시)
  reply(history: Msg[], lang: Lang, type: MbtiType, note?: string, onText?: (soFar: string) => void): Promise<string>;
  // 지각용 짧은 판단 (JSON 스키마 강제). 없으면 규칙 지각만 사용 (목업·웹)
  judge?(history: Msg[], lang: Lang, type: MbtiType, instruction: string, schema: object): Promise<string>;
  // 임의 메시지 + JSON 스키마 생성 (기억 돌아보기). background=true면 답장이 오면 중단되고 양보함
  structured?(messages: ChatMsg[], schema: object, opts: { nPredict: number; background?: boolean }): Promise<string>;
  // 모델 로드 + 고정 프롬프트 앞부분 미리 계산 (첫 답장 지연 단축)
  warm?(lang: Lang, type: MbtiType): Promise<void>;
  // 문장 임베딩 (선택: 기억 검색 모델 파일이 있을 때만, 없으면 null)
  embed?(text: string, kind: 'query' | 'passage'): Promise<number[] | null>;
}

const canned: Record<Lang, Record<'sad' | 'tired' | 'happy' | 'default', string[]>> = {
  ko: {
    sad: ['진짜? 많이 속상했겠다…', '그 상황이면 나라도 서운했을 거야. 내가 옆에 있어줄게'],
    tired: ['오늘 진짜 고생 많았어.', '아무것도 하지 말고 푹 쉬자 응? 내가 토닥토닥 해줄게'],
    happy: ['우와 대박!! 완전 잘됐다', '역시 너야 ㅎㅎ 오늘은 축하해야지'],
    default: ['응응 듣고 있어!', '더 얘기해줘. 너 얘기 듣는 거 좋아'],
  },
  en: {
    sad: ["Oh no, really? That must've hurt...", "Anyone would feel that way. I'm right here with you"],
    tired: ['You worked so hard today.', "Let's just rest tonight, okay? I've got you"],
    happy: ['Wait, that’s amazing!!', "I knew you could do it. We're celebrating"],
    default: ["I'm listening!", 'Tell me more, I love hearing about your day'],
  },
  ja: {
    sad: ['え、ほんとに？それはつらかったね…', 'そんなの誰でも悲しくなるよ。そばにいるからね'],
    tired: ['今日ほんとにお疲れさま。', '今日は何もしないでゆっくりしよ？よしよし'],
    happy: ['え、すごい！！よかったね', 'さすがだよ笑 今日はお祝いしなきゃ'],
    default: ['うんうん、聞いてるよ！', 'もっと聞かせて。君の話好きだから'],
  },
};

const cues: [keyof (typeof canned)['ko'], RegExp][] = [
  ['sad', /속상|서운|슬퍼|울|짜증|화나|sad|upset|cry|hurt|angry|悲し|寂し|泣|ムカ/i],
  ['tired', /피곤|힘들|지쳐|야근|tired|exhausted|long day|疲れ|しんど|残業/i],
  ['happy', /합격|붙었|좋아|신나|대박|기뻐|happy|passed|excited|great|嬉し|やった|合格/i],
];

// 남친에게 묻는 말 ("넌 먹었어?") — 임시 답장도 자기 얘기로 받기
const aboutHim = /(넌|너는|너도)\s?.*\?|\byou\b.*\?|君は.*？|あなたは.*？/i;
const aboutHimReply: Record<Lang, string[]> = {
  ko: ['나도 잘 챙겼어 ㅎㅎ 너는 어땠어?', '나? 나는 너 생각하고 있었지 ㅎㅎ 너는?'],
  en: ["I'm good, thanks for asking! How about you?", 'Me? I was just thinking about you. You?'],
  ja: ['俺もちゃんとしてるよ笑 君は？', '俺？君のこと考えてた笑 君は？'],
};
let lastMock = '';

// 임시 응답 (웹 프리뷰·모델 없음·LLM 실패). 같은 답을 연속으로 반복하지 않음
export const mockEngine: Engine = {
  async reply(history, lang) {
    const last = [...history].reverse().find((m) => m.sender === 'me')?.text ?? '';
    const key = cues.find(([, re]) => re.test(last))?.[0] ?? 'default';
    const options = aboutHim.test(last) ? aboutHimReply[lang] : [canned[lang][key].join(' '), ...canned[lang][key].slice().reverse().slice(0, 1)];
    const pick = options.find((o) => o !== lastMock) ?? options[0];
    lastMock = pick;
    return pick;
  },
};
