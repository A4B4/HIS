// 사용자 설정 로드·저장 + 파생값(화면 언어, 남친 이름).
import { useEffect, useState } from 'react';
import { detectLang, type Lang } from '../i18n';
import { DEFAULT_NAMES, setHerName } from '../persona';
import { defaultSettings, loadSettings, saveSettings, type Settings } from '../storage';

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    loadSettings().then((s) => {
      setSettings(s);
      setLoaded(true);
    });
  }, []);

  // 그녀 이름 → system 프롬프트 (같은 커밋의 App 예열·답장 effect보다 먼저 실행됨)
  useEffect(() => setHerName(settings.userName), [settings.userName]);

  // 일부만 바꾸기 (설정 화면·대화 중 이름 저장 — 최신 설정 기준이라 서로의 변경을 덮지 않음)
  const patch = (p: Partial<Settings>) =>
    setSettings((prev) => {
      const next = { ...prev, ...p };
      saveSettings(next);
      return next;
    });

  const lang: Lang = settings.lang === 'auto' ? detectLang() : settings.lang;
  const name = settings.bfName.trim() || DEFAULT_NAMES[lang];
  return { settings, loaded, patch, lang, name };
}
