// 설정 화면의 AI 모델 영역: 상태, 다운로드/가져오기/삭제, 성능 수치.
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, font, radius, size } from '../theme';
import { t, type Lang } from '../i18n';
import { deleteEmbed, deleteModel, downloadModel, embedReady, gpuFriendly, importEmbedFromDevice, importModelFromDevice, MODEL, modelFileName, modelStatus, type ModelStatus } from '../model';
import { gpuEnabled, setGpu, stats, unloadEmbed, unloadLlm } from '../llm';
import { exportDiagnostics } from '../diagnostics';

export function ModelSection({ lang, onChanged }: { lang: Lang; onChanged: (s: ModelStatus) => void }) {
  const [status, setStatus] = useState<ModelStatus>('missing');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [embed, setEmbed] = useState(false);
  const [gpu, setGpuState] = useState(gpuEnabled());
  const [file, setFile] = useState(MODEL.file);

  const refresh = useCallback(async () => {
    setEmbed(await embedReady());
    const s = await modelStatus();
    setStatus(s);
    onChanged(s);
  }, [onChanged]);

  useEffect(() => {
    embedReady().then(setEmbed);
    modelFileName().then(setFile);
    modelStatus().then((s) => {
      setStatus(s);
      onChanged(s);
    });
  }, [onChanged]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    } finally {
      setBusy(false);
      setProgress(null);
      refresh();
    }
  };

  const label = { missing: 'modelMissing', partial: 'modelPartial', ready: 'modelReady' } as const;
  const perf = [
    stats.loadMs != null && `load ${(stats.loadMs / 1000).toFixed(1)}s`,
    stats.promptMs != null && `prompt ${stats.promptTokens}tok ${(stats.promptMs / 1000).toFixed(1)}s`,
    stats.tokPerSec != null && `gen ${stats.tokPerSec} tok/s`,
    stats.judgeMs != null && `judge ${(stats.judgeMs / 1000).toFixed(1)}s`,
    stats.warmMs != null && `warm ${(stats.warmMs / 1000).toFixed(1)}s`,
    stats.reflectMs != null && `memory ${(stats.reflectMs / 1000).toFixed(1)}s`,
    stats.embedMs != null && `embed ${stats.embedMs}ms`,
    stats.ctx != null && `ctx ${stats.ctx}`,
    stats.gpu != null && `gpu ${stats.gpu ? 'on' : 'off'}`,
  ].filter(Boolean);

  return (
    <View style={styles.wrap}>
      <Text style={styles.name}>{file.replace(/\.gguf$/i, '')}</Text>
      <Text style={styles.status}>{t(lang, label[status])}</Text>
      {progress != null && <Text style={styles.status}>{Math.round(progress * 100)}%</Text>}
      {busy && progress == null && <Text style={styles.status}>{t(lang, 'working')}</Text>}
      {!!error && <Text style={styles.error}>{error}</Text>}
      {!busy && status !== 'ready' && (
        <>
          <Btn label={t(lang, status === 'partial' ? 'resume' : 'download')} onPress={() => run(() => downloadModel(setProgress))} />
          <Btn
            label={t(lang, 'importFile')}
            onPress={() =>
              run(async () => {
                if (!(await importModelFromDevice())) return;
                const f = await modelFileName();
                setFile(f);
                await setGpu(gpuFriendly(f)); // Q4_0·Q6_K면 GPU 자동 켜기, 아니면 끄기
                setGpuState(gpuFriendly(f));
              })
            }
          />
        </>
      )}
      {!busy && status !== 'missing' && (
        <Btn
          label={t(lang, 'deleteModel')}
          danger
          onPress={() =>
            run(async () => {
              await unloadLlm();
              await deleteModel();
            })
          }
        />
      )}
      <Text style={styles.sub}>{`${t(lang, 'embedModel')}: ${t(lang, embed ? 'embedOn' : 'embedOff')}`}</Text>
      {!busy && (
        <Btn
          label={t(lang, embed ? 'deleteModel' : 'importFile')}
          danger={embed}
          onPress={() =>
            run(async () => {
              await unloadEmbed();
              if (embed) await deleteEmbed();
              else await importEmbedFromDevice();
            })
          }
        />
      )}
      {!!stats.lastError && <Text style={styles.error}>{`last error: ${stats.lastError}`}</Text>}
      {perf.length > 0 && <Text style={styles.perf}>{`${t(lang, 'perf')}: ${perf.join(' · ')}`}</Text>}
      {!busy && status === 'ready' && !gpuFriendly(file) && <Text style={styles.sub}>{t(lang, 'gpuNeedsQ40')}</Text>}
      {!busy && status === 'ready' && gpuFriendly(file) && (
        <Btn
          label={`${t(lang, 'gpuAccel')}: ${t(lang, gpu ? 'on' : 'off')}`}
          onPress={() => run(async () => (await setGpu(!gpu), setGpuState(!gpu)))}
        />
      )}
      {!busy && <Btn label={t(lang, 'exportDiag')} onPress={() => run(exportDiagnostics)} />}
    </View>
  );
}

function Btn({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} style={styles.btn} accessibilityRole="button">
      <Text style={[styles.btnT, danger && styles.danger]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, borderWidth: 1, borderColor: colors.border, gap: 4 },
  name: { fontFamily: font, fontSize: size.body, fontWeight: '800', color: colors.text },
  status: { fontFamily: font, fontSize: size.caption, color: colors.sub },
  error: { fontFamily: font, fontSize: size.meta, color: colors.danger },
  btn: { minHeight: 44, justifyContent: 'center' },
  btnT: { fontFamily: font, fontSize: size.small, color: colors.primaryText, fontWeight: '700' },
  danger: { color: colors.danger },
  perf: { fontFamily: font, fontSize: size.meta, color: colors.sub, marginTop: 4 },
  sub: { fontFamily: font, fontSize: size.caption, color: colors.sub, marginTop: 8 },
});
