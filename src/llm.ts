// llama.rn 기반 온디바이스 엔진. Android/iOS 개발용 빌드에서만 동작(Expo Go·웹 불가).
// 메시지 구성: system(프롬프트 v3.1) → few-shot → 최근 대화 → 사용자 메시지.
import { Platform } from 'react-native';
import type { Engine } from './engine';
import type { Lang } from './i18n';
import { buildMessages } from './messages';
import { modelPath } from './model';

type LlamaContext = import('llama.rn').LlamaContext;

export interface LlmStats {
  loadMs?: number; // 모델 로딩 시간
  promptMs?: number; // 프롬프트 처리 시간 (첫 토큰까지)
  promptTokens?: number;
  tokPerSec?: number; // 생성 속도
  predicted?: number;
  gpu?: boolean;
  lastError?: string;
}

export const stats: LlmStats = {};

const STOP = ['<end_of_turn>', '<eos>', '<|im_end|>', '<|endoftext|>'];

let ctx: LlamaContext | null = null;
let loading: Promise<LlamaContext> | null = null;

export function llmSupported() {
  return Platform.OS === 'android' || Platform.OS === 'ios';
}

export async function loadLlm(onProgress?: (p: number) => void): Promise<LlamaContext> {
  if (ctx) return ctx;
  if (loading) return loading;
  loading = (async () => {
    const { initLlama } = await import('llama.rn');
    const t0 = Date.now();
    const c = await initLlama(
      { model: modelPath(), n_ctx: 4096, n_batch: 512, use_mmap: true, use_mlock: false, n_gpu_layers: 0 },
      (p) => onProgress?.(p / 100),
    );
    stats.loadMs = Date.now() - t0;
    stats.gpu = c.gpu;
    ctx = c;
    return c;
  })();
  try {
    return await loading;
  } finally {
    loading = null;
  }
}

export async function unloadLlm() {
  if (!ctx) return;
  const c = ctx;
  ctx = null;
  await c.release();
}

export function createLlamaEngine(name: () => string): Engine {
  return {
    async reply(history, lang, type) {
      const c = await loadLlm();
      const res = await c.completion({
        messages: buildMessages(history, lang, type, name()),
        n_predict: 200,
        temperature: 0.7,
        top_p: 0.9,
        stop: STOP,
        enable_thinking: false,
      });
      const t = res.timings;
      Object.assign(stats, {
        promptMs: Math.round(t.prompt_ms),
        promptTokens: t.prompt_n,
        tokPerSec: Math.round(t.predicted_per_second * 10) / 10,
        predicted: t.predicted_n,
      });
      return res.text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    },
  };
}
