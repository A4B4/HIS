// 모듈 의존성 그래프 (GRAFT 대용): src/·App.tsx·index.ts의 import를 파싱 → 계층·순환·팬인/팬아웃 리포트 + mermaid.
// 사용: npx tsx scripts/module-graph.ts [--mermaid]
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const ROOT = resolve(__dirname, '..');
const files: string[] = [];
const walk = (d: string) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) {
      if (f !== '__tests__') walk(p);
    } else if (/\.tsx?$/.test(f)) files.push(p);
  }
};
walk(join(ROOT, 'src'));
files.push(join(ROOT, 'App.tsx'), join(ROOT, 'index.ts'));

const id = (p: string) => relative(ROOT, p).replace(/\.tsx?$/, '');
const resolveImport = (from: string, spec: string) => {
  const base = resolve(dirname(from), spec);
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')]) if (files.includes(c)) return c;
  return null;
};

const edges = new Map<string, Set<string>>();
const external = new Map<string, Set<string>>();
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  const deps = new Set<string>();
  const ext = new Set<string>();
  for (const m of src.matchAll(/(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]/g)) {
    const spec = m[1] ?? m[2] ?? m[3];
    if (spec.startsWith('.')) {
      const r = resolveImport(f, spec);
      if (r) deps.add(id(r));
    } else if (!spec.endsWith('.json')) ext.add(spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);
  }
  edges.set(id(f), deps);
  external.set(id(f), ext);
}

// 순환 탐지 (DFS)
const cycles: string[][] = [];
const state = new Map<string, number>();
const stack: string[] = [];
const dfs = (n: string) => {
  state.set(n, 1);
  stack.push(n);
  for (const d of edges.get(n) ?? []) {
    if (state.get(d) === 1) cycles.push([...stack.slice(stack.indexOf(d)), d]);
    else if (!state.get(d)) dfs(d);
  }
  stack.pop();
  state.set(n, 2);
};
for (const n of edges.keys()) if (!state.get(n)) dfs(n);

const fanIn = new Map<string, number>();
for (const ds of edges.values()) for (const d of ds) fanIn.set(d, (fanIn.get(d) ?? 0) + 1);
const reachable = (start: string) => {
  const seen = new Set<string>([start]);
  const q = [start];
  while (q.length) for (const d of edges.get(q.shift()!) ?? []) if (!seen.has(d)) (seen.add(d), q.push(d));
  return seen;
};
const used = reachable('index');
const unused = [...edges.keys()].filter((n) => !used.has(n));
const loc = (n: string) => readFileSync(join(ROOT, `${n}${existsTs(n)}`), 'utf8').split('\n').length;
function existsTs(n: string) {
  return files.includes(join(ROOT, `${n}.tsx`)) ? '.tsx' : '.ts';
}
const native = ['react-native', 'expo-', 'llama.rn', '@react-native', 'react-native-'];
const pure = [...edges.keys()].filter((n) => {
  const all = reachable(n);
  return [...all].every((x) => [...(external.get(x) ?? [])].every((e) => !native.some((p) => e.startsWith(p)) && e !== 'react'));
});

if (process.argv.includes('--mermaid')) {
  const lines = ['flowchart LR'];
  for (const [n, ds] of edges) for (const d of ds) lines.push(`  ${n.replace(/[/.]/g, '_')}["${n}"] --> ${d.replace(/[/.]/g, '_')}["${d}"]`);
  console.log(lines.join('\n'));
} else {
  const rows = [...edges.keys()].sort().map((n) => `${n.padEnd(34)} ${String(loc(n)).padStart(4)}줄  in ${String(fanIn.get(n) ?? 0).padStart(2)}  out ${String(edges.get(n)!.size).padStart(2)}  ${pure.includes(n) ? '순수' : '네이티브'}`);
  console.log(`모듈 ${edges.size}개 · 순환 ${cycles.length} · 진입점에서 안 쓰이는 모듈 ${unused.length}`);
  console.log(rows.join('\n'));
  if (cycles.length) console.log('\n순환:\n' + cycles.map((c) => c.join(' → ')).join('\n'));
  if (unused.length) console.log('\n미사용(앱 번들 밖):\n' + unused.join('\n'));
}
