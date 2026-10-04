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
    backup: '백업',
    backupHint: '대화·기억을 비밀번호로 암호화한 파일로 저장해요. 공유 화면에서 Google Drive 등에 저장하세요. 비밀번호를 잊으면 아무도 복원할 수 없어요.',
    backupPass: '백업 비밀번호 (8자 이상)',
    backupCreate: '백업 만들기',
    backupRestore: '백업에서 복원',
    restoreConfirm: '지금 대화가 백업 내용으로 바뀌어요.',
    backupDone: '백업 파일을 만들었어요',
    restoreDone: '복원했어요',
    badPass: '비밀번호가 맞지 않거나 파일이 손상됐어요',
    badFile: 'HIS 백업 파일이 아니에요',
    weakPass: '비밀번호는 8자 이상',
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
    embedModel: '기억 검색 모델 (선택)',
    embedOn: '사용 중 — 뜻으로 기억을 찾아요',
    embedOff: '없음 — 단어로 기억을 찾아요',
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
    backup: 'Backup',
    backupHint: 'Saves your chats and memories as a file encrypted with your password. Pick Google Drive (or anywhere) in the share sheet. If you forget the password, no one can restore it.',
    backupPass: 'Backup password (8+ characters)',
    backupCreate: 'Create backup',
    backupRestore: 'Restore from backup',
    restoreConfirm: 'Your current chat will be replaced.',
    backupDone: 'Backup file created',
    restoreDone: 'Restored',
    badPass: 'Wrong password or damaged file',
    badFile: 'Not a HIS backup file',
    weakPass: 'Use 8+ characters',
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
    embedModel: 'Memory search model (optional)',
    embedOn: 'On — finds memories by meaning',
    embedOff: 'Off — finds memories by keywords',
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
    backup: 'バックアップ',
    backupHint: 'トークと記憶をパスワードで暗号化したファイルに保存します。共有画面でGoogleドライブなどに保存してください。パスワードを忘れると誰も復元できません。',
    backupPass: 'バックアップ用パスワード（8文字以上）',
    backupCreate: 'バックアップを作成',
    backupRestore: 'バックアップから復元',
    restoreConfirm: '今のトークがバックアップの内容に置き換わります。',
    backupDone: 'バックアップを作成しました',
    restoreDone: '復元しました',
    badPass: 'パスワードが違うか、ファイルが壊れています',
    badFile: 'HISのバックアップファイルではありません',
    weakPass: '8文字以上にしてください',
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
    embedModel: '記憶検索モデル（任意）',
    embedOn: '使用中 — 意味で記憶を探します',
    embedOff: 'なし — 単語で記憶を探します',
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
