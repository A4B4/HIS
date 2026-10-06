// 자기 교정 기억: 그녀가 남친 답장에 보인 불만("동문서답", "회피", "질문 많아"…)을 종류별로 기억해 다음 대화의 판단 단서로 씀.
// 모델 가중치 학습이 아니라 '그녀가 싫어한 것' 메모 — 앱을 껐다 켜도 이어짐 (kv 암호화 저장, 대화 삭제 시 초기화)
// 진단 1~8차: 같은 불만이 세션마다 되풀이됨 ("자연스럽게 해", "동문서답하나?", "왜 답변 회피하시남", "잔다는데 무슨 기억타령")
export type LessonKind = 'offtopic' | 'dodge' | 'questions' | 'repeat' | 'pushy' | 'stiff';
export type Lessons = Partial<Record<LessonKind, { n: number; at: number }>>;

const PATTERNS: [LessonKind, RegExp][] = [
  ['offtopic', /동문서답|삼천포|뚱딴지|뜬금|엉뚱|무슨 소리|문맥|딴소리|off.?topic|out of nowhere|話が飛|関係ない/i],
  ['dodge', /회피|피하(네|노|냐|시|는)|대답.{0,4}(안|피)|답변.{0,4}(안|피)|dodg|avoid(ing)? (my|the) question|はぐらか/i],
  ['questions', /질문.{0,6}(많|쏟|그만)|캐묻|취조|기억타령|물어보는\s?거 맞|too many questions|stop asking|質問.{0,4}(多|ばかり)/i],
  ['repeat', /똑같은|또 그러|같은 말|반복|repeat|same thing|同じこと/i],
  ['pushy', /급해|너무 빨라|속사포|천천히|too fast|slow down|急ぎすぎ|早すぎ/i],
  ['stiff', /딱딱|로봇|AI 같|기계 같|robot|stiff|ロボット|機械みたい/i],
];

// 판단 단서(영어, 판단 블록의 Hints) — 가장 많이 들은 것부터
const HINTS: Record<LessonKind, string> = {
  offtopic: 'stay on what she just said, never jump to another topic',
  dodge: 'answer her questions directly in your first sentence',
  questions: 'ask fewer questions; react and share your feeling instead',
  repeat: "don't reuse lines you already said",
  pushy: 'keep it short and calm, one point at a time',
  stiff: 'sound casual and natural, like a real boyfriend texting',
};
const DAY = 86_400_000;

// 그녀의 메시지가 남친 답장에 대한 불만이면 기록 (직전 말풍선이 남친일 때만 호출)
export function learn(lessons: Lessons, text: string, now: number): Lessons {
  const hit = PATTERNS.filter(([, re]) => re.test(text)).map(([k]) => k);
  if (!hit.length) return lessons;
  const next = { ...lessons };
  for (const k of hit) next[k] = { n: (next[k]?.n ?? 0) + 1, at: now };
  return next;
}

// 최근 30일 안에 들은 불만 → 많이 들은 순 최대 3개
export function lessonHints(lessons: Lessons, now: number): string[] {
  return (Object.entries(lessons) as [LessonKind, { n: number; at: number }][])
    .filter(([, v]) => now - v.at < 30 * DAY)
    .sort((a, b) => b[1].n - a[1].n || b[1].at - a[1].at)
    .slice(0, 3)
    .map(([k, v]) => `she complained before${v.n > 1 ? ` (${v.n}x)` : ''}: ${HINTS[k]}`);
}

// 질문 과다 불만을 2번 이상 들었으면 질문 박자를 더 엄격하게 (최근 말풍선에 질문이 있었으면 이번엔 묻지 않음)
export const strictQuestions = (lessons: Lessons, now: number) => (lessons.questions?.n ?? 0) >= 2 && now - lessons.questions!.at < 30 * DAY;
