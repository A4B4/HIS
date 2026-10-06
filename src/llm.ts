// llama.rn 기반 온디바이스 엔진. Android/iOS 네이티브 빌드에서만 동작(Expo Go·웹 불가).
// 메시지 구성: system(prompts.json 고정) → few-shot → 최근 대화 → 사용자 메시지(또는 상황 안내).
// 컨텍스트는 1개 → 모든 생성은 순서대로(run). 백그라운드 작업(기억 돌아보기·예열)은 답장이 오면 중단하고 양보한다.
import { AppState, Platform } from 'react-native';
import type { Engine } from './engine';
import type { Lang } from './i18n';
import { buildMessages, type ChatMsg } from './messages';
import { cleanModelText, looksGarbled, offPersona } from './guard';
import { dropSession, embedPath, embedReady, gpuFriendly, modelFileName, modelPath, sessionPath, visionPath, visionReady } from './model';
import type { MbtiType } from './persona';
import prompts from './prompts.json';
import { DEFAULT_PERF, updatePerf, type Perf } from './agent/ContextBudget';

type LlamaContext = import('llama.rn').LlamaContext;

export interface LlmStats {
  loadMs?: number; // 모델 로딩 시간
  promptMs?: number; // 프롬프트 처리 시간 (첫 토큰까지)
  promptTokens?: number;
  tokPerSec?: number; // 생성 속도
  predicted?: number;
  gpu?: boolean;
  judgeMs?: number; // LLM 욕구 판단 시간
  warmMs?: number; // 예열(고정 프롬프트 계산) 시간
  reflectMs?: number; // 기억 돌아보기 시간 (생성만)
  reflectInfo?: string; // 돌아보기 프롬프트·생성 분해 + 앱 상태 (진단)
  finish?: string; // 마지막 답장 종료 사유 (context_full·interrupted·truncated)
  embedMs?: number; // 기억 검색 임베딩 1회 시간
  ctx?: string; // 이번 턴 맥락 예산 사용량 (used/budget, 뺀 후보 수)
  judgeCount?: number; // LLM 판단 호출 누적 (진단용)
  lastNeed?: string; // 마지막 판단 (설정 화면 표시용)
  lastError?: string;
  gpuReason?: string; // GPU 미사용 이유
  fgs?: string; // 백그라운드 유지 서비스 상태 (진단)
  sys?: string; // llama.cpp 시스템 정보 (진단)
  lib?: string; // Android 네이티브 라이브러리 변형
}

export const stats: LlmStats = {};

// 기기 실측 속도 (맥락 예산·판단 여부 결정, ContextBudget). 앱을 다시 켜도 이어서 학습
const PERF_KEY = 'fbf.perf.v1';
let perf: Perf = { ...DEFAULT_PERF };
export const getPerf = () => perf;
let perfLoaded = false;
async function loadPerf() {
  if (perfLoaded) return;
  perfLoaded = true;
  try {
    const raw = await (await import('./kv')).getItem(PERF_KEY);
    if (raw) perf = { ...DEFAULT_PERF, ...JSON.parse(raw) };
  } catch {}
}
// GPU 가속 (설정에서 켬): Android = Adreno OpenCL (Q4_0·Q6_K 모델에서 가속, Q4_K_M은 대부분 CPU로 돌아감)
// 빌드에 OpenCL 변형(rnllama_v8_2_dotprod_i8mm_hexagon_opencl) 포함 필요 — install_preview.bat이 포함
const GPU_KEY = 'fbf.gpu.v1';
let gpuOn = false;
export const gpuEnabled = () => gpuOn;
async function loadGpu() {
  try {
    // GPU는 Q4_0·Q6_K 모델에서만 (Q4_K_M을 OpenCL로 돌리면 출력이 깨지고 발열 — 실기기 확인)
    gpuOn = (await (await import('./kv')).getItem(GPU_KEY)) === '1' && gpuFriendly(await modelFileName());
  } catch {}
}
export async function setGpu(on: boolean) {
  gpuOn = on && gpuFriendly(await modelFileName());
  await quiet(async () => (await import('./kv')).setItem(GPU_KEY, on ? '1' : '0'));
  await resetKv(); // 다음 답장 때 새 설정으로 다시 로드 (다른 백엔드에서 계산한 KV는 쓰지 않음)
  perf = { ...DEFAULT_PERF }; // 속도가 달라지므로 다시 학습
}

// 메모리·파일의 KV 캐시를 모두 버림 → 다음 생성은 프롬프트를 처음부터 계산
async function resetKv() {
  await unloadLlm();
  await quiet(dropSession);
}

function learnPerf(s: Parameters<typeof updatePerf>[1]) {
  perf = updatePerf(perf, s);
  quiet(async () => (await import('./kv')).setItem(PERF_KEY, JSON.stringify(perf)));
}

// llama.rn JSI 함수는 Promise가 아닌 값을 돌려줄 때가 있음 → .catch를 바로 붙이면 "Cannot read property 'catch' of undefined" (실기기 GPU 전환 때 발생)
const quiet = (fn: () => unknown) => Promise.resolve().then(fn).catch(() => {});

const STOP = ['<end_of_turn>', '<eos>', '<|im_end|>', '<|endoftext|>'];

const N_CTX = 4096;
let ctx: LlamaContext | null = null;
let loading: Promise<LlamaContext> | null = null;

export function llmSupported() {
  return Platform.OS === 'android' || Platform.OS === 'ios';
}

// 사용자에게 보이는 준비 상태 (화면 위 공지 띠): 모델 불러오기(약 10초)·예열(첫 실행·업데이트 후 약 30초)
// "처음에 느리면 바로 지운다"(사용자) → 기다리는 이유를 알려 줌
export type LlmPhase = 'idle' | 'loading' | 'warming' | 'seeing'; // seeing = 사진 이해 파일 불러오는 중
let phase: LlmPhase = 'idle';
const phaseSubs = new Set<(p: LlmPhase) => void>();
function setPhase(p: LlmPhase) {
  phase = p;
  phaseSubs.forEach((f) => f(p));
}
export function onLlmPhase(f: (p: LlmPhase) => void): () => void {
  phaseSubs.add(f);
  f(phase);
  return () => {
    phaseSubs.delete(f);
  };
}

export async function loadLlm(): Promise<LlamaContext> {
  if (ctx) return ctx;
  if (loading) return loading;
  if (releasing) await releasing.catch(() => {}); // 4.6GB 두 벌 동시 적재 방지
  if (ctx) return ctx;
  if (loading) return loading;
  setPhase('loading');
  loading = (async () => {
    await loadPerf();
    await loadGpu();
    const { initLlama } = await import('llama.rn');
    const t0 = Date.now();
    const c = await initLlama({
      model: modelPath(),
      n_ctx: N_CTX,
      n_batch: 512,
      use_mmap: true,
      use_mlock: false,
      n_gpu_layers: gpuOn ? 99 : 0,
      // OpenCL에서 세션(KV) 저장·불러오기를 쓰려면 필요 (llama.rn README)
      ...(gpuOn ? { kv_unified: true, flash_attn_type: 'off' } : {}),
    });
    stats.loadMs = Date.now() - t0;
    // c.gpu는 'GPU 장치가 목록에 있음'일 뿐 (OpenCL 변형이면 n_gpu_layers 0이어도 true — 진단 4차) → 실제 오프로드 여부로 기록
    stats.gpu = gpuOn && c.gpu;
    stats.gpuReason = gpuOn && !c.gpu ? c.reasonNoGPU || undefined : undefined; // GPU 켰는데 못 쓴 이유 (진단)
    stats.sys = String(c.systemInfo ?? '').slice(0, 240); // CPU 기능·스레드 (진단)
    stats.lib = String((c as unknown as { androidLib?: string }).androidLib ?? ''); // 로드된 네이티브 변형 (OpenCL 포함 여부)
    ctx = c;
    return c;
  })();
  try {
    return await loading;
  } finally {
    loading = null;
    setPhase('idle');
  }
}

// 모델 내리기: 생성 중에 release하면 네이티브 상태가 깨져 이후 모든 생성이 0토큰 (진단 6차: 앱을 떠난 사이 기억 정리 중에
// 5분 언로드 타이머가 해제 → 돌아와서 빈 답장만 반복). 백그라운드 작업은 멈추고, 진행 중인 작업이 끝난 뒤 해제. 새 로드는 해제 후에
let current: Promise<unknown> | null = null; // 지금 생성 중인 작업
let releasing: Promise<void> | null = null;
export function unloadLlm(): Promise<void> {
  const c = ctx;
  if (!c) return releasing ?? Promise.resolve();
  ctx = null;
  if (bgActive) quiet(() => c.stopCompletion());
  const r = (current ?? Promise.resolve())
    .catch(() => {})
    .then(() => c.release())
    .finally(() => {
      if (releasing === r) releasing = null;
    });
  releasing = r;
  return r;
}

// ---------- 임베딩 (선택, 별도 소형 컨텍스트) ----------
let embedCtx: Promise<LlamaContext | null> | null = null;
const EMBED_PREFIX = { query: 'query: ', passage: 'passage: ' }; // e5 계열 규약 (다른 모델엔 영향 작음)

async function loadEmbed(): Promise<LlamaContext | null> {
  embedCtx ??= (async () => {
    if (!(await embedReady())) return null;
    const { initLlama } = await import('llama.rn');
    return initLlama({ model: embedPath(), embedding: true, n_ctx: 512, n_batch: 512, use_mmap: true, n_gpu_layers: 0 });
  })().catch((e) => {
    stats.lastError = `embed: ${String(e?.message ?? e)}`;
    return null;
  });
  const c = await embedCtx;
  if (!c) embedCtx = null; // 파일을 나중에 가져오면 다시 시도
  return c;
}

export async function unloadEmbed() {
  const c = await embedCtx;
  embedCtx = null;
  await c?.release();
}

// ---------- 생성 순서 관리 ----------
let chain: Promise<unknown> = Promise.resolve();
let bgActive = false; // 지금 백그라운드 작업이 생성 중
let fgWaiting = 0; // 대기 중인 답장 수

function run<T>(fn: (c: LlamaContext) => Promise<T>, background = false): Promise<T> {
  if (!background) {
    fgWaiting++;
    if (bgActive && ctx) {
      const c = ctx;
      quiet(() => c.stopCompletion()); // 답장 우선
    }
  }
  const next = chain.then(async () => {
    if (background && fgWaiting > 0) throw new Error('preempted');
    const c = await loadLlm();
    bgActive = background;
    const p = fn(c);
    current = p;
    try {
      return await p;
    } finally {
      bgActive = false;
      current = null;
    }
  });
  chain = next.catch(() => {});
  return background ? next : next.finally(() => fgWaiting--);
}

// 앱을 다시 열 때 고정 프롬프트 계산을 건너뛰도록 KV 상태를 파일로 보관
// 파일 이름 = 계산 설정 지문: 백엔드(GPU면 kv_unified·flash_attn도 다름)·n_ctx·llama.rn 빌드. 프롬프트가 바뀌는 건 llama.rn이 토큰 비교로 알아서 재계산
async function warmContext(c: LlamaContext, lang: Lang, type: MbtiType, name: string) {
  setPhase('warming');
  try {
    await warmInner(c, lang, type, name);
  } finally {
    setPhase('idle');
  }
}
async function warmInner(c: LlamaContext, lang: Lang, type: MbtiType, name: string) {
  const t0 = Date.now();
  const { BuildInfo } = await import('llama.rn');
  const path = sessionPath(`${gpuOn ? 'gpu' : 'cpu'}-${N_CTX}-${BuildInfo.number}`);
  await quiet(() => dropSession(path)); // 다른 설정의 옛 캐시 파일 정리
  await quiet(() => c.loadSession(path)); // 없거나 프롬프트가 바뀌었으면 무시 (앞부분 불일치 → 자동 재계산)
  await c.completion({ messages: buildMessages([], lang, type, name, '…'), n_predict: 1, stop: STOP, enable_thinking: false });
  await quiet(() => c.saveSession(path));
  stats.warmMs = Date.now() - t0;
}

// ---------- 사진 (선택 비전 파일) ----------
// 사진이 처음 올 때만 비전 파일을 불러옴(평소 대화는 가볍게). 컨텍스트가 바뀌면(언로드·재로드) 다시
let visionCtx: LlamaContext | null = null;
async function withMedia(c: LlamaContext, msgs: ChatMsg[], lang: Lang): Promise<ChatMsg[]> {
  const hasImage = msgs.some((m) => Array.isArray(m.content) && m.content.some((p) => p.type === 'image_url'));
  if (!hasImage) return msgs;
  if (visionCtx !== c && (await visionReady())) {
    setPhase('seeing');
    try {
      const ok = await Promise.resolve(c.initMultimodal({ path: visionPath(), use_gpu: false })).catch(() => false);
      if (ok) visionCtx = c;
      else stats.lastError = 'vision: init failed';
    } finally {
      setPhase('idle');
    }
  }
  if (visionCtx === c) return msgs;
  // 비전 파일이 없거나 실패: 사진을 빼고 "볼 수 없으니 지어내지 말고 물어봐" (내용을 아는 척하면 거짓말)
  return msgs.map((m) =>
    Array.isArray(m.content)
      ? { ...m, content: m.content.map((p) => (p.type === 'text' ? p.text : '')).join('') + `\n${prompts.photo_unseen[lang]}` }
      : m,
  );
}

export function createLlamaEngine(name: () => string): Engine {
  return {
    async reply(history, lang, type, note, onText) {
      let acc = '';
      let killed = false;
      // 토큰마다: 첫 문장 스트리밍 + 깨진 출력이면 즉시 중단 (끝까지 생성하면 발열·지연 — 실기기 199토큰 쓰레기 출력)
      const onToken = (d: { token: string; accumulated_text?: string }) => {
        const soFar = d.accumulated_text ?? (acc += d.token);
        if (!killed && ((soFar.length > 40 && looksGarbled(soFar, lang)) || offPersona(soFar))) {
          killed = true;
          const c = ctx;
          if (c) quiet(() => c.stopCompletion());
        }
        if (!killed) onText?.(soFar);
      };
      const res = await run(async (c) => c.completion({
        messages: await withMedia(c, buildMessages(history, lang, type, name(), note), lang),
        n_predict: 160, // 답장은 2~4문장(보통 40~120토큰) — 최악의 경우 생성 시간·발열 상한
        temperature: 0.7,
        top_p: 0.9,
        stop: STOP,
        enable_thinking: false,
      }, onToken));
      const t = res.timings;
      Object.assign(stats, {
        promptMs: Math.round(t.prompt_ms),
        promptTokens: t.prompt_n,
        tokPerSec: Math.round(t.predicted_per_second * 10) / 10,
        predicted: t.predicted_n,
      });
      learnPerf({ promptTokens: t.prompt_n, promptMs: t.prompt_ms });
      // 종료 사유 (진단): 빈 답장이면 원인 구분 — 컨텍스트 가득·중단·잘림
      stats.finish = [res.context_full && 'context_full', res.interrupted && 'interrupted', res.truncated && 'truncated'].filter(Boolean).join(',') || undefined;
      const out = cleanModelText(res.text);
      if (!out && !killed && !res.interrupted) {
        await resetKv(); // 아무것도 안 나옴 = 컨텍스트 상태 이상 → 새로 로드해 다시 (호출부가 재시도)
        throw new Error(`empty output → reload${stats.finish ? ` (${stats.finish})` : ''}`);
      }
      if (looksGarbled(out, lang) || offPersona(out)) {
        // 깨진 글자·비서 말투 = 계산 상태 이상(GPU 미지원 형식, 깨진 KV 캐시). 같은 KV로 다시 해도 같음 → 버리고 처음부터 (호출부가 재시도)
        if (gpuOn && looksGarbled(out, lang)) await setGpu(false); // GPU 출력이 깨지면 CPU로 (setGpu가 KV도 버림)
        else await resetKv();
        throw new Error('broken output → KV reset');
      }
      return out;
    },
    async judge(history, lang, type, instruction, schema) {
      const t0 = Date.now();
      const res = await run((c) => c.completion({
        messages: buildMessages(history, lang, type, name(), instruction),
        n_predict: 80,
        temperature: 0.2,
        stop: STOP,
        enable_thinking: false,
        response_format: { type: 'json_schema', json_schema: { strict: true, schema } },
      }));
      stats.judgeMs = Date.now() - t0;
      stats.judgeCount = (stats.judgeCount ?? 0) + 1;
      learnPerf({ judgeMs: stats.judgeMs });
      stats.lastNeed = res.text.slice(0, 200);
      return cleanModelText(res.text);
    },
    async structured(messages: ChatMsg[], schema, { nPredict, background }) {
      let t0 = Date.now();
      const res = await run(
        (c) => {
          t0 = Date.now(); // 대기·로드 제외, 생성만 (진단 5차 reflectMs 833초 — 대기 포함이라 원인 구분 불가)
          return c.completion({
            messages,
            n_predict: nPredict,
            temperature: 0.2,
            stop: STOP,
            enable_thinking: false,
            response_format: { type: 'json_schema', json_schema: { strict: true, schema } },
          });
        },
        background,
      );
      if (res.interrupted) throw new Error('preempted');
      if (background) {
        const t = res.timings;
        stats.reflectMs = Date.now() - t0;
        // 프롬프트·생성 분해 + 앱 상태 (백그라운드면 OS가 CPU를 낮춰 느릴 수 있음)
        stats.reflectInfo = `prompt ${t.prompt_n}tok ${Math.round(t.prompt_ms)}ms · gen ${t.predicted_n}tok ${Math.round(t.predicted_per_second * 10) / 10}/s · ${AppState.currentState}`;
      }
      return cleanModelText(res.text);
    },
    async embed(text, kind) {
      const c = await loadEmbed();
      if (!c) return null;
      const t0 = Date.now();
      const r = await c.embedding(EMBED_PREFIX[kind] + text.slice(0, 400), { embd_normalize: 2 });
      stats.embedMs = Date.now() - t0;
      return r.embedding;
    },
    async warm(lang, type) {
      await run((c) => warmContext(c, lang, type, name()), true);
    },
  };
}
