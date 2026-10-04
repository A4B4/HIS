// 화면 문구 다국어(한·영·일). 시스템 언어 자동 감지.
export type Lang = 'ko' | 'en' | 'ja';

const dict = {
  ko: {
    placeholder: '메시지 입력',
    read: '읽음',
    personality: '성격',
    am: '오전',
    pm: '오후',
    onDevice: '모든 대화는 이 기기에만 저장돼요',
    likeHint: '마음에 드는 답장을 길게 누르면 ♡ — 그 말투를 더 닮아가요',
    settings: '설정',
    bfName: '이름',
    language: '언어',
    privacy: '개인정보',
    clearChat: '대화 기록 삭제',
    clearConfirm: '정말 모든 대화를 지울까요?',
    cancel: '취소',
    del: '삭제',
    model: 'AI 모델',
    modelMissing: '모델이 없어요. 대화는 임시 응답으로 진행돼요',
    modelPartial: '다운로드가 중단됐어요',
    modelReady: '준비 완료 (기기 안에서만 실행)',
    download: '다운로드 (약 4.6GB, Wi-Fi 권장)',
    resume: '이어받기',
    importFile: '기기 파일에서 가져오기',
    deleteModel: '모델 삭제',
    working: '처리 중…',
    perf: '성능',
    newMessage: '새 메시지가 왔어요',
  },
  en: {
    placeholder: 'Message',
    read: 'Read',
    personality: 'Personality',
    am: 'AM',
    pm: 'PM',
    onDevice: 'Chats stay on this device only',
    likeHint: 'Long-press a reply you love to ♡ it — he’ll lean into that style',
    settings: 'Settings',
    bfName: 'Name',
    language: 'Language',
    privacy: 'Privacy',
    clearChat: 'Clear chat history',
    clearConfirm: 'Delete all messages?',
    cancel: 'Cancel',
    del: 'Delete',
    model: 'AI model',
    modelMissing: 'No model yet. Chat uses placeholder replies',
    modelPartial: 'Download paused',
    modelReady: 'Ready (runs only on this device)',
    download: 'Download (~4.6GB, Wi-Fi recommended)',
    resume: 'Resume',
    importFile: 'Import from device file',
    deleteModel: 'Delete model',
    working: 'Working…',
    perf: 'Performance',
    newMessage: 'You have a new message',
  },
  ja: {
    placeholder: 'メッセージを入力',
    read: '既読',
    personality: '性格',
    am: '午前',
    pm: '午後',
    onDevice: 'トークはこの端末だけに保存されます',
    likeHint: '好きな返信を長押しで♡ — その話し方に近づいていきます',
    settings: '設定',
    bfName: '名前',
    language: '言語',
    privacy: 'プライバシー',
    clearChat: 'トーク履歴を削除',
    clearConfirm: 'すべてのトークを削除しますか？',
    cancel: 'キャンセル',
    del: '削除',
    model: 'AIモデル',
    modelMissing: 'モデルがありません。仮の返信で動作します',
    modelPartial: 'ダウンロードが中断されました',
    modelReady: '準備完了（この端末内でのみ実行）',
    download: 'ダウンロード（約4.6GB、Wi-Fi推奨）',
    resume: '再開',
    importFile: '端末のファイルから読み込む',
    deleteModel: 'モデルを削除',
    working: '処理中…',
    perf: 'パフォーマンス',
    newMessage: '新しいメッセージが届きました',
  },
} as const;

export type Key = keyof typeof dict.ko;

export function detectLang(): Lang {
  const code = Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); // expo-localization 대신 Hermes Intl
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
