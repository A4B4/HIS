import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, font, radius, size } from '../theme';
import { t, type Lang } from '../i18n';
import { MBTI_TYPES, types } from '../persona';
import type { Settings } from '../storage';
import { HeartIcon, LockIcon } from '../icons';
import { ModelSection } from './ModelSection';
import { BackupSection } from './BackupSection';
import { ScreenHeader } from './ScreenHeader';
import { llmSupported } from '../llm';
import type { ModelStatus } from '../model';

interface Props {
  settings: Settings;
  lang: Lang; // 현재 화면 언어
  defaultName: string;
  onChange: (p: Partial<Settings>) => void;
  onClearChat: () => void;
  onClose: () => void;
  onModelChanged: (s: ModelStatus) => void;
  onRestored: () => void; // 백업 복원 후 화면 다시 불러오기
}

const LANGS: { v: Settings['lang']; label: string }[] = [
  { v: 'auto', label: 'Auto' },
  { v: 'ko', label: '한국어' },
  { v: 'en', label: 'English' },
  { v: 'ja', label: '日本語' },
];

export function SettingsScreen({ settings, lang, defaultName, onChange, onClearChat, onClose, onModelChanged, onRestored }: Props) {
  const [confirm, setConfirm] = useState(false);

  return (
    <View style={styles.root}>
      <ScreenHeader title={t(lang, 'settings')} backLabel={t(lang, 'a11yBack')} onBack={onClose} />

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Section title={t(lang, 'bfName')}>
          <NameInput value={settings.bfName} max={12} placeholder={defaultName} onCommit={(v) => onChange({ bfName: v })} />
        </Section>

        <Section title={t(lang, 'myName')}>
          <NameInput value={settings.userName} max={10} onCommit={(v) => onChange({ userName: v })} />
        </Section>

        <Section title={t(lang, 'personality')}>
          <View style={styles.grid}>
            {MBTI_TYPES.map((m) => {
              const on = settings.type === m;
              return (
                <Pressable key={m} onPress={() => onChange({ type: m })} style={[styles.card, on && styles.on]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                  <Text style={[styles.mbti, on && styles.onText]}>{m}</Text>
                  <Text style={[styles.tag, on && styles.onText]} numberOfLines={1}>
                    {types[m].tag[lang]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Section>

        <Section title={t(lang, 'language')}>
          <Pills options={LANGS.map(({ v, label }) => ({ key: v, label, on: settings.lang === v, onPress: () => onChange({ lang: v }) }))} />
        </Section>

        {llmSupported() && (
          <Section title={t(lang, 'model')}>
            <ModelSection lang={lang} onChanged={onModelChanged} />
          </Section>
        )}

        {llmSupported() && (
          <Section title={t(lang, 'backup')}>
            <BackupSection lang={lang} onRestored={onRestored} />
          </Section>
        )}

        <Section title={t(lang, 'notifPreview')}>
          <Pills
            options={[true, false].map((v) => ({ key: String(v), label: t(lang, v ? 'previewOn' : 'previewOff'), on: settings.notifPreview === v, onPress: () => onChange({ notifPreview: v }) }))}
          />
        </Section>

        <Section title={t(lang, 'privacy')}>
          <View style={styles.box}>
            <View style={styles.notice}>
              <LockIcon size={14} />
              <Text style={styles.noticeT}>{t(lang, 'onDevice')}</Text>
            </View>
            <View style={styles.notice}>
              <HeartIcon size={14} />
              <Text style={styles.noticeT}>{t(lang, 'likeHint')}</Text>
            </View>
          </View>
        </Section>

        {confirm ? (
          <View style={styles.confirm}>
            <Text style={styles.confirmT}>{t(lang, 'clearConfirm')}</Text>
            <Pills
              options={[
                { key: 'cancel', label: t(lang, 'cancel'), on: false, onPress: () => setConfirm(false) },
                {
                  key: 'del',
                  label: t(lang, 'del'),
                  on: true,
                  danger: true,
                  onPress: () => {
                    onClearChat();
                    setConfirm(false);
                  },
                },
              ]}
            />
          </View>
        ) : (
          <Pressable onPress={() => setConfirm(true)} style={styles.clear} accessibilityRole="button">
            <Text style={styles.clearT}>{t(lang, 'clearChat')}</Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View>
      <Text style={styles.section} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

// 이름은 다 쓰고 나서 저장 — 글자마다 저장하면 매번 암호화 쓰기 + system 프롬프트(그녀 이름)가 바뀌어 대화 캐시가 깨짐
function NameInput({ value, max, placeholder, onCommit }: { value: string; max: number; placeholder?: string; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  const commit = () => {
    if (draft !== value) onCommit(draft.trim());
  };
  // 입력 중에 뒤로 가기로 화면이 닫혀도 저장 (blur가 안 올 수 있음)
  const last = useRef(commit);
  useEffect(() => {
    last.current = commit;
  });
  useEffect(() => () => last.current(), []);
  return (
    <TextInput
      style={styles.input}
      value={draft}
      onChangeText={(v) => setDraft(v.slice(0, max))}
      onEndEditing={commit}
      onSubmitEditing={commit}
      onBlur={commit}
      returnKeyType="done"
      placeholder={placeholder}
      placeholderTextColor={colors.sub}
    />
  );
}

type Pill = { key: string; label: string; on: boolean; danger?: boolean; onPress: () => void };
function Pills({ options }: { options: Pill[] }) {
  return (
    <View style={styles.row}>
      {options.map((o) => (
        <Pressable key={o.key} onPress={o.onPress} style={[styles.pill, o.on && (o.danger ? styles.danger : styles.on)]} accessibilityRole="button" accessibilityState={{ selected: o.on }}>
          <Text style={[styles.pillT, o.on && styles.onText]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 16, paddingBottom: 48 },
  section: { fontFamily: font, fontSize: size.caption, fontWeight: '800', color: colors.sub, marginTop: 24, marginBottom: 10, letterSpacing: 0.3 },
  input: {
    minHeight: 48,
    backgroundColor: colors.surface,
    borderRadius: 16,
    paddingHorizontal: 16,
    fontFamily: font,
    fontSize: size.body,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: {
    width: '48%',
    flexGrow: 1,
    minHeight: 64,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  on: { backgroundColor: colors.primary, borderColor: colors.primary },
  danger: { backgroundColor: colors.danger, borderColor: colors.danger },
  mbti: { fontFamily: font, fontSize: size.body, fontWeight: '800', color: colors.text, letterSpacing: 1 },
  tag: { fontFamily: font, fontSize: size.caption, color: colors.sub, marginTop: 2 },
  onText: { color: colors.onPrimary },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pillT: { fontFamily: font, fontSize: size.small, fontWeight: '600', color: colors.text },
  box: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 10, borderWidth: 1, borderColor: colors.border },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  noticeT: { flex: 1, fontFamily: font, fontSize: size.caption, lineHeight: 19, color: colors.sub },
  clear: { marginTop: 24, minHeight: 44, justifyContent: 'center' },
  clearT: { fontFamily: font, fontSize: size.small, fontWeight: '600', color: colors.danger },
  confirm: { marginTop: 24, gap: 10 },
  confirmT: { fontFamily: font, fontSize: size.small, color: colors.text },
});
