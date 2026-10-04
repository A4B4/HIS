// 설정 > 백업: 비밀번호로 암호화한 백업 파일을 만들어 공유(Drive에 저장 등), 또는 백업 파일에서 복원.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors } from '../theme';
import { t, type Lang } from '../i18n';
import { MIN_PASS } from '../backup';
import { exportBackup, importBackup } from '../backupIO';

const ERR: Record<string, 'badPass' | 'badFile' | 'weakPass'> = { 'bad-pass': 'badPass', 'bad-file': 'badFile', 'weak-pass': 'weakPass' };

export function BackupSection({ lang, onRestored }: { lang: Lang; onRestored: () => void }) {
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [confirm, setConfirm] = useState(false);
  const ok = pass.length >= MIN_PASS;

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setMsg(t(lang, 'working'));
    await new Promise((r) => setTimeout(r, 50)); // '처리 중' 먼저 그리기 (비밀번호 키 계산이 수 초 걸림)
    try {
      setMsg(await fn());
    } catch (e) {
      const k = ERR[String((e as Error)?.message)];
      setMsg(k ? t(lang, k) : String((e as Error)?.message ?? e));
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.hint}>{t(lang, 'backupHint')}</Text>
      <TextInput
        value={pass}
        onChangeText={setPass}
        placeholder={t(lang, 'backupPass')}
        placeholderTextColor={colors.sub}
        secureTextEntry
        autoCapitalize="none"
        style={styles.input}
      />
      {!!msg && <Text style={styles.msg}>{msg}</Text>}
      {!busy && !confirm && (
        <View style={styles.row}>
          <Pressable disabled={!ok} onPress={() => run(async () => (await exportBackup(pass), t(lang, 'backupDone')))} style={styles.btn}>
            <Text style={[styles.btnT, !ok && styles.off]}>{t(lang, 'backupCreate')}</Text>
          </Pressable>
          <Pressable disabled={!ok} onPress={() => setConfirm(true)} style={styles.btn}>
            <Text style={[styles.btnT, !ok && styles.off]}>{t(lang, 'backupRestore')}</Text>
          </Pressable>
        </View>
      )}
      {!busy && confirm && (
        <View style={styles.row}>
          <Text style={styles.msg}>{t(lang, 'restoreConfirm')}</Text>
          <Pressable onPress={() => setConfirm(false)} style={styles.btn}>
            <Text style={styles.btnT}>{t(lang, 'cancel')}</Text>
          </Pressable>
          <Pressable
            onPress={() =>
              run(async () => {
                if (!(await importBackup(pass))) return '';
                onRestored();
                return t(lang, 'restoreDone');
              })
            }
            style={styles.btn}
          >
            <Text style={[styles.btnT, styles.danger]}>{t(lang, 'backupRestore')}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: '#fff', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.divider, gap: 8 },
  hint: { fontSize: 12, color: colors.sub, lineHeight: 17 },
  input: { borderRadius: 10, borderWidth: 1, borderColor: colors.divider, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: colors.text },
  msg: { fontSize: 12, color: colors.text },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 },
  btn: { paddingVertical: 6 },
  btnT: { fontSize: 14, color: colors.accent, fontWeight: '600' },
  off: { color: colors.divider },
  danger: { color: '#E5537A' },
});
