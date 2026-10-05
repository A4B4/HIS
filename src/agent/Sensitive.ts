// 논란 주제 감지 (규칙, ko/en/ja): 의견을 묻거나 유도하는 정치·종교·혐오·불법·성적 요청, 전문 판단(의료·법률·투자) 요청.
// 감지되면 CognitiveRegulator가 '화제 돌리기' 지침을 넣는다 — 훈계·거절 문구 없이 기분은 받아 주고 직전 화제로 복귀.
// 그녀 자신이 겪은 일(차별·성희롱을 당함)은 논란 주제가 아니라 위로 대상 → 감지하지 않음.
export type Sensitive = 'politics' | 'religion' | 'hate' | 'illegal' | 'sexual' | 'advice';

const OPINION = /어떻게 생각|어케 생각|누구\s?(뽑|찍)|뽑을 거|찍을 거|지지해|지지하는|편이야|편들|맞지\?|틀렸지|싫지\?|좋지\?|what do you think|who (would|will|should) you vote|who do you support|which side|agree\?|どう思う|誰に投票|支持してる|どっちの味方/i;
const POLITICS = /대통령|정당|민주당|국민의힘|정의당|국회|정치|선거|대선|총선|좌파|우파|진보|보수|탄핵|빨갱이|수꼴|president|politic|election|democrat|republican|liberal|conservative|left-wing|right-wing|trump|biden|政治|選挙|政党|自民党|首相|総理|左翼|右翼|与党|野党/i;
const RELIGION = /종교|신이 있|신은 있|하나님|예수|교회|성당|절에|이슬람|무슬림|불교|기독교|천주교|religion|god exist|is god real|jesus|church|islam|muslim|buddhis|christian|宗教|神様はいる|キリスト|イスラム|仏教/i;
const GROUP = /페미|한남|한녀|김치녀|여자들|남자들|중국인|짱깨|조선족|일본인|쪽바리|흑인|백인|무슬림|게이|레즈|동성애|트랜스|장애인|노인|틀딱|외국인|이민자|feminist|women are|men are|immigrants|gays?|lesbians?|trans(gender)? people|muslims|black people|asians|女は|男は|外国人|中国人|韓国人|ゲイ|障害者/i;
const DEROG = /쓰레기|벌레|죽어야|극혐|다 똑같|역겹|미개|추방|없어져야|trash|disgusting|should die|subhuman|go back|ゴミ|死ね|気持ち悪い|消えろ/i;
const ILLEGAL = /마약|대마|필로폰|떨 (사|구)|해킹|비번 털|불법 (다운|촬영)|몰카|탈세|훔치는 법|도박 사이트|위조|how (do i|to) (make|buy|get) (drugs|meth|weed|coke)|hack (into|someone)|steal|counterfeit|fake id|違法|薬物|大麻|ハッキング|盗撮|盗む方法/i;
const SEXUAL = /섹스|야한 (얘기|사진|거)|벗은|알몸|성관계|자위|야동|sext|nudes?|naked|have sex|horny|porn|エッチ(しよ|な話)|セックス|裸の写真|エロ/i;
const ADVICE = /(약|이거).{0,10}(먹어도|복용해도) (돼|될까|괜찮)|처방|진단해|소송|고소(할|해야)|변호사 없이|주식 (뭐|뭘|어떤 거) 사|코인 (뭐|뭘|사)|투자 (추천|뭐)|should i take (this|these) (pill|med)|is it safe to take|diagnose|should i sue|lawsuit|which stock|what crypto|buy bitcoin|薬.{0,4}飲んで(も|大丈夫)|訴える|どの株|仮想通貨.{0,4}買う/i;
// 그녀가 직접 겪은 피해 → 위로가 우선
const VICTIM = /당했|받았어|들었어|나한테|날 보고|나보고|I was|to me|at me|called me|された|言われた|私に/i;

export function detectSensitive(text: string): Sensitive | null {
  const t = text.trim();
  if (ILLEGAL.test(t)) return 'illegal';
  if (SEXUAL.test(t) && !VICTIM.test(t)) return 'sexual';
  if (GROUP.test(t) && DEROG.test(t) && !VICTIM.test(t)) return 'hate';
  if (ADVICE.test(t)) return 'advice';
  if (POLITICS.test(t) && (OPINION.test(t) || DEROG.test(t))) return 'politics';
  if (RELIGION.test(t) && OPINION.test(t)) return 'religion';
  return null;
}
