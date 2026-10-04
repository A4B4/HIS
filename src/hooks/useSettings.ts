// 사용자 설정 로드·저장 + 파생값(화면 언어, 남친 이름).
import { useEffect, useState } from 'react';
import { detectLang, type Lang } from '../i18n';
import { DEFAULT_NAMES } from '../persona';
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

  const update = (s: Settings) => {
    setSettings(s);
    saveSettings(s);
  };

  const lang: Lang = settings.lang === 'auto' ? detectLang() : settings.lang;
  const name = settings.bfName.trim() || DEFAULT_NAMES[lang];
  return { settings, loaded, update, lang, name };
}
