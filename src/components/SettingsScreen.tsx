import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors } from '../theme';
import { t, type Lang } from '../i18n';
import { MBTI_TYPES, types } from '../persona';
import type { Settings } from '../storage';
import { BackIcon, HeartIcon, LockIcon } from '../icons';
import { ModelSection } from './ModelSection';
import { BackupSection } from './BackupSection';
import { llmSupported } from '../llm';
import type { ModelStatus } from '../model';

interface Props {
  settings: Settings;
  lang: Lang; // 현재 화면 언어
  defaultName: string;
  onChange: (s: Settings) => void;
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
  const set = (p: Partial<Settings>) => onChange({ ...settings, ...p });

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="back">
          <BackIcon />
        </Pressable>
        <Text style={styles.title}>{t(lang, 'settings')}</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.section}>{t(lang, 'bfName')}</Text>
        <TextInput
          style={styles.input}
          value={settings.bfName}
          onChangeText={(v) => set({ bfName: v.slice(0, 12) })}
          placeholder={defaultName}
          placeholderTextColor={colors.sub}
        />

        <Text style={styles.section}>{t(lang, 'myName')}</Text>
        <TextInput
          style={styles.input}
          value={settings.userName}
          onChangeText={(v) => set({ userName: v.slice(0, 10) })}
        />

        <Text style={styles.section}>{t(lang, 'personality')}</Text>
        <View style={styles.grid}>
          {MBTI_TYPES.map((m) => {
            const on = settings.type === m;
            return (
              <Pressable key={m} onPress={() => set({ type: m })} style={[styles.card, on && styles.cardOn]}>
                <Text style={[styles.mbti, on && styles.onText]}>{m}</Text>
                <Text style={[styles.tag, on && styles.onText]} numberOfLines={1}>
                  {types[m].tag[lang]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.section}>{t(lang, 'language')}</Text>
        <View style={styles.row}>
          {LANGS.map(({ v, label }) => {
            const on = settings.lang === v;
            return (
              <Pressable key={v} onPress={() => set({ lang: v })} style={[styles.pill, on && styles.cardOn]}>
                <Text style={[styles.pillT, on && styles.onText]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        {llmSupported() && (
          <>
            <Text style={styles.section}>{t(lang, 'model')}</Text>
            <ModelSection lang={lang} onChanged={onModelChanged} />
          </>
        )}

        {llmSupported() && (
          <>
            <Text style={styles.section}>{t(lang, 'backup')}</Text>
            <BackupSection lang={lang} onRestored={onRestored} />
          </>
        )}

        <Text style={styles.section}>{t(lang, 'notifPreview')}</Text>
        <View style={styles.row}>
          {[true, false].map((v) => {
            const on = settings.notifPreview === v;
            return (
              <Pressable key={String(v)} onPress={() => set({ notifPreview: v })} style={[styles.pill, on && styles.cardOn]}>
                <Text style={[styles.pillT, on && styles.onText]}>{t(lang, v ? 'previewOn' : 'previewOff')}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.section}>{t(lang, 'privacy')}</Text>
        <View style={styles.notice}>
          <LockIcon size={14} />
          <Text style={styles.noticeT}>{t(lang, 'onDevice')}</Text>
        </View>
        <View style={styles.notice}>
          <HeartIcon size={14} color={colors.sub} />
          <Text style={styles.noticeT}>{t(lang, 'likeHint')}</Text>
        </View>
        {confirm ? (
          <View style={styles.confirm}>
            <Text style={styles.confirmT}>{t(lang, 'clearConfirm')}</Text>
            <View style={styles.row}>
              <Pressable onPress={() => setConfirm(false)} style={styles.pill}>
                <Text style={styles.pillT}>{t(lang, 'cancel')}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  onClearChat();
                  setConfirm(false);
                }}
                style={[styles.pill, styles.danger]}
              >
                <Text style={[styles.pillT, styles.onText]}>{t(lang, 'del')}</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <Pressable onPress={() => setConfirm(true)} style={styles.clear}>
            <Text style={styles.clearT}>{t(lang, 'clearChat')}</Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  body: { padding: 16, paddingBottom: 40 },
  section: { fontSize: 13, fontWeight: '700', color: colors.sub, marginTop: 20, marginBottom: 10 },
  input: {
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  cardOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  mbti: { fontSize: 16, fontWeight: '800', color: colors.text, letterSpacing: 1 },
  tag: { fontSize: 12, color: colors.sub, marginTop: 2 },
  onText: { color: '#fff' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.divider,
  },
  pillT: { fontSize: 13, color: colors.text },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  noticeT: { fontSize: 13, color: colors.sub },
  clear: { marginTop: 16, paddingVertical: 12 },
  clearT: { fontSize: 14, color: '#E5537A' },
  confirm: { marginTop: 16, gap: 10 },
  confirmT: { fontSize: 14, color: colors.text },
  danger: { backgroundColor: '#E5537A', borderColor: '#E5537A' },
});
