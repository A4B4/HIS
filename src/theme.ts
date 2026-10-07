// 디자인 토큰 — 로즈 팔레트 + 둥근 글꼴 Nunito (ui-ux-pro-max 추천: romantic rose + warm orange, soft·rounded·warm)
// 대비(WCAG, 배경 bg 기준): text 8.7 · sub 5.8 · primaryText 5.7 · 흰 글씨 on primary 4.7. secondary·cta는 장식에만 (글자 X)
// 글꼴: app.json expo-font 플러그인이 Nunito 400·600·700·800을 'Nunito' 한 패밀리로 넣음 → fontWeight로 굵기 선택.
// 한글·일본어는 Nunito에 없어 시스템 글꼴로 대체(굵기는 유지)
export const colors = {
  bg: '#FFF1F2',
  surface: '#FFFFFF',
  bubbleBf: '#FFE4E6',
  bubbleMe: '#FFFFFF',
  border: '#FECDD3',
  text: '#881337',
  sub: '#8F4A5C',
  primary: '#E11D48', // 채움(버튼·선택) — 위 글자는 onPrimary
  primaryText: '#BE123C', // 배경 위 강조 글자·아이콘 (primary는 글자로 쓰기엔 대비 4.3)
  onPrimary: '#FFFFFF',
  secondary: '#FB7185', // 장식 (아바타·점)
  cta: '#F97316', // 장식 강조 (오늘·기념일)
  danger: '#BE123C',
};

export const font = 'Nunito';
export const size = { body: 16, small: 14, caption: 13, meta: 12, title: 18 };
export const radius = { bubble: 20, input: 24, card: 20 };
