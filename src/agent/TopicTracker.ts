// 화제 흐름: 그녀가 화제를 바꾸기 전까지 남친이 그 얘기를 파고들게(dig), 답이 짧아지면 억지로 잇지 않게(waning).
// 실사용 첫 테스트(2026-10-05): "내가 무슨 운동했는지 궁금하니?" → "뭐든 네가 좋으면 됐지 … 저녁 뭐 먹어?" — 화제를 놓침.
import { endsWithQuestion, type Msg } from '../logic';
import { detectSensitive } from './Sensitive';

const SHORT_ACK = /^(응+|웅+|ㅇㅇ|ㅇㅋ|그래|그렇구나|알겠어|ok(ay)?|k|yeah|yep|sure|うん|そっか|そうなんだ|了解)[.!~ㅋㅎ]*$/i;
const INVITE = /궁금하(니|지|냐|면)|궁금해\?|물어봐|맞춰\s?봐|뭔지 알아\?|guess what|wanna know|want to know|ask me|気になる\?|聞いて|当ててみて/i;

function herGroups(history: Msg[]): string[] {
  const out: string[] = [];
  let cur: string[] = [];
  for (const m of history) {
    if (m.sender === 'me') cur.push(m.text);
    else if (cur.length) {
      out.push(cur.join(' '));
      cur = [];
    }
  }
  if (cur.length) out.push(cur.join(' '));
  return out;
}

export interface TopicFlow {
  invite: boolean; // "궁금해?" — 물어봐 달라는 신호
  waning: boolean; // 짧은 맞장구가 두 번 연속
  anchor?: string; // 돌아갈 직전 화제 (그녀의 이전 메시지, 논란·짧은 맞장구 제외)
  asked?: boolean; // 직전 남친 답장이 질문으로 끝났음 → 이번엔 묻지 않고 들어 주기 (매 턴 질문 = 취조, 진단 5차)
  question?: boolean; // 그녀가 물었음 → 먼저 바로 답하기 (진단 2·6차: "캐치캐치를 알아?" → "어떤 노래가 제일 좋아?"로 회피)
  closing?: boolean; // 자러 가거나 마치려 함 → 질문 없이 마무리 인사
}

// 그녀 마지막 말이 질문인가: "?" 또는 물음 어미("~니", "~냐", "~까", "어때"…)
// (평서문과 겹치는 "알아·맞아·그치·아니"는 제외 — 물음표가 있을 때만 질문)
// 귀여운·사투리 물음 어미 포함: "뭐할거닝", "뭐하노", "피하시남" (진단 8차)
const ASKS = /((?<!^아)니|닝|냐|냥|나요|까|어때|볼래|줄래|할래|노|시남)[\s~ㅎㅋ.]*$|^(why|what|how|do you|are you|did you|can you)\b|か[\s。]*$/i;
// 자러 가거나 대화를 마치려는 신호 → 질문 없이 다정하게 마무리 (진단 7차: "졸리네", "자게 냅두라", "디비자라"에 질문 5연속 → "잔다는데 무슨 기억타령이노")
const CLOSING = /졸려|졸리|잘게|잘래|자야|잔다|자러|자게\s?(냅|놔|둬)|디비\s?자|이만\s?(잘|갈|자)|들어가\s?볼게|가볼게|씻고\s?올게|good ?night|gotta go|going to (bed|sleep)|sleepy|heading to bed|おやすみ|寝る|眠い|もう寝/i;

export function topicFlow(history: Msg[], userText: string): TopicFlow {
  const g = herGroups(history);
  const prev = g.length >= 2 ? g[g.length - 2] : '';
  const short = (t: string) => SHORT_ACK.test(t.trim());
  // 실사용: 빵집 얘기에 질문 3연속 → "식빵이영", "없는거같아" → 화제 전환. 직전에 그가 물었는데 짧게만 답하면 또 묻지 않음
  // 글자 없는 말풍선("😊"만)은 건너뜀 — 질문 뒤에 이모지만 따로 와도 질문으로 끝난 것 (진단 6차: 이 때문에 listen이 한 번도 안 걸림)
  const lastBf = [...history].reverse().find((m) => m.sender === 'bf' && /[\p{L}\p{N}]/u.test(m.text))?.text ?? '';
  const terse = [...userText.trim()].length <= 8 && endsWithQuestion(lastBf) && !/[?？]/.test(userText);
  const anchor = g
    .slice(0, -1)
    .reverse()
    .find((t) => t.trim().length >= 4 && !short(t) && !detectSensitive(t));
  const asked = endsWithQuestion(lastBf);
  const lastLine = userText.trim().split('\n').pop() ?? '';
  const question = /[?？]/.test(userText) || ASKS.test(lastLine.trim());
  return { invite: INVITE.test(userText), waning: (short(userText) && !!prev && short(prev)) || terse, anchor: anchor ? anchor.slice(0, 40) : undefined, asked, question, closing: CLOSING.test(userText) };
}
