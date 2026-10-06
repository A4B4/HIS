// 설정 화면의 AI 모델 영역: 상태, 다운로드/가져오기/삭제, 성능 수치.
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';
import { t, type Lang } from '../i18n';
import { deleteEmbed, deleteModel, deleteVision, downloadModel, embedReady, gpuFriendly, importEmbedFromDevice, importModelFromDevice, importVisionFromDevice, MODEL, modelFileName, modelStatus, visionReady, type ModelStatus } from '../model';
import { gpuEnabled, setGpu, stats, unloadEmbed, unloadLlm } from '../llm';
import { exportDiagnostics } from '../diagnostics';

export function ModelSection({ lang, onChanged }: { lang: Lang; onChanged: (s: ModelStatus) => void }) {
  const [status, setStatus] = useState<ModelStatus>('missing');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [embed, setEmbed] = useState(false);
  const [vision, setVision] = useState(false); // 사진 이해 파일(mmproj)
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
    visionReady().then(setVision);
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
      <Text style={styles.sub}>{`${t(lang, 'visionModel')}: ${t(lang, vision ? 'visionOn' : 'visionOff')}`}</Text>
      {!busy && (
        <Btn
          label={t(lang, vision ? 'deleteModel' : 'importFile')}
          danger={vision}
          onPress={() =>
            run(async () => {
              if (vision) {
                await unloadLlm(); // 사진 이해가 붙은 컨텍스트를 내리고 삭제
                await deleteVision();
              } else await importVisionFromDevice();
              setVision(await visionReady());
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
    <Pressable onPress={onPress} style={styles.btn}>
      <Text style={[styles.btnT, danger && { color: '#E5537A' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: '#fff', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.divider, gap: 6 },
  name: { fontSize: 15, fontWeight: '700', color: colors.text },
  status: { fontSize: 13, color: colors.sub },
  error: { fontSize: 12, color: '#E5537A' },
  btn: { paddingVertical: 8 },
  btnT: { fontSize: 14, color: colors.accent, fontWeight: '600' },
  perf: { fontSize: 11, color: colors.sub, marginTop: 4 },
  sub: { fontSize: 13, color: colors.sub, marginTop: 8 },
});
