/**
 * 노회 서식 사이트(forms.json) 읽기 — 계약 docs/19 §5.
 * 교회 사이트는 서식 사이트의 데이터를 "믿지 않고" 검증해서 쓴다: https·공개 주소만, 5초·2MB·리다이렉트 3회 제한,
 * 모양이 틀리면 읽기 실패, 화면에는 글자 그대로(이스케이프)만 그리고 링크는 https 만 쓴다.
 * 이 파일은 서식 사이트 코드(form_service)를 가져다 쓰지 않는다 — 계약만 지키는 독립된 소비자다.
 */
export const SUPPORTED_SCHEMA = 1;
export const MAX_BYTES = 2 * 1024 * 1024;
export const FETCH_TIMEOUT_MS = 5000;
export const MAX_REDIRECTS = 3;
export const FRESH_MS = 5 * 60 * 1000;
export const STALE_MAX_MS = 7 * 24 * 60 * 60 * 1000;

export type RemoteCategory = { slug: string; label: string; code: string; full: string };
export type RemoteFile = { url: string; name: string; bytes: number };
export type RemoteForm = { id: string; category: string; code: string; title: string; note?: string; registeredAt: string; files: { hwp?: RemoteFile; pdf?: RemoteFile; hwpx?: RemoteFile } };
export type RemoteForms = { presbytery: { id: string; name: string }; categories: RemoteCategory[]; forms: RemoteForm[] };

const str = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** 사설·내부 주소로 향하는지(사용자가 넣은 주소를 서버가 읽으므로 막는다). 허용되면 null, 아니면 이유 */
export function sourceProblem(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw); } catch { return "주소 모양이 올바르지 않습니다."; }
  if (u.protocol !== "https:") return "https:// 로 시작하는 주소만 쓸 수 있습니다.";
  if (u.username || u.password) return "주소에 아이디·비밀번호를 넣을 수 없습니다.";
  if (u.port && u.port !== "443") return "기본 포트(443)만 쓸 수 있습니다.";
  const h = u.hostname.toLowerCase();
  if (h.startsWith("[") || /^\d+$/.test(h) || /^\d+\.\d+\.\d+\.\d+$/.test(h)) return "숫자 주소(IP)는 쓸 수 없습니다. 도메인 주소를 넣어 주세요.";
  if (!h.includes(".") || h === "localhost" || /\.(localhost|local|internal|lan|home|corp|test|invalid|example)$/.test(h)) return "공개된 도메인 주소만 쓸 수 있습니다.";
  return null;
}

/** 받은 JSON 검증(계약 §2.3). 통과하면 화면에 쓸 값만 골라 새로 만든다(모르는 칸은 버린다). 실패는 문제 목록 */
export function parseForms(value: unknown): { ok: true; data: RemoteForms } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const o = (value ?? {}) as Record<string, unknown>;
  if (typeof value !== "object" || value === null) return { ok: false, errors: ["JSON 객체가 아닙니다."] };
  if (!Number.isInteger(o.schemaVersion) || (o.schemaVersion as number) < 1) errors.push("schemaVersion 이 없습니다.");
  else if ((o.schemaVersion as number) > SUPPORTED_SCHEMA) errors.push(`schemaVersion ${o.schemaVersion} 은 아직 지원하지 않습니다.`);
  const p = o.presbytery as Record<string, unknown> | undefined;
  if (!p || !str(p.id, 40) || !str(p.name, 60)) errors.push("presbytery 가 올바르지 않습니다.");
  if (!Array.isArray(o.categories) || o.categories.length === 0 || o.categories.length > 30) errors.push("categories 가 올바르지 않습니다.");
  if (!Array.isArray(o.forms) || o.forms.length > 5000) errors.push("forms 가 올바르지 않습니다.");
  if (errors.length) return { ok: false, errors };
  const categories: RemoteCategory[] = [];
  for (const [i, c] of (o.categories as Record<string, unknown>[]).entries()) {
    if (!c || !str(c.slug, 40) || !str(c.label, 40) || !str(c.code, 4) || !str(c.full, 80)) { errors.push(`categories[${i}] 가 올바르지 않습니다.`); continue; }
    categories.push({ slug: c.slug, label: c.label, code: c.code, full: c.full });
  }
  const slugs = new Set(categories.map((c) => c.slug));
  const forms: RemoteForm[] = [];
  for (const [i, f] of (o.forms as Record<string, unknown>[]).entries()) {
    const at = `forms[${i}]`;
    if (!f || !str(f.id, 64) || !str(f.code, 12) || !str(f.title, 200) || !str(f.category, 40) || !slugs.has(f.category)) { errors.push(`${at} 의 필수 칸이 올바르지 않습니다.`); continue; }
    if (typeof f.registeredAt !== "string" || !DATE.test(f.registeredAt)) { errors.push(`${at}.registeredAt 이 올바르지 않습니다.`); continue; }
    const files: RemoteForm["files"] = {};
    const fs = (f.files ?? {}) as Record<string, Record<string, unknown>>;
    for (const ext of ["hwp", "pdf", "hwpx"] as const) {
      const x = fs[ext];
      if (x === undefined) continue;
      if (!x || !str(x.url, 2000) || sourceProblem(x.url) !== null || !str(x.name, 200) || !Number.isFinite(x.bytes) || (x.bytes as number) < 0) { errors.push(`${at}.files.${ext} 가 올바르지 않습니다(https 공개 주소만 가능).`); continue; }
      files[ext] = { url: x.url, name: x.name, bytes: x.bytes as number };
    }
    if (!files.hwp && !files.pdf && !files.hwpx) { errors.push(`${at} 에 파일이 없습니다.`); continue; }
    forms.push({ id: f.id, category: f.category, code: f.code, title: f.title, ...(typeof f.note === "string" && f.note ? { note: f.note.slice(0, 200) } : {}), registeredAt: f.registeredAt, files });
  }
  if (errors.length) return { ok: false, errors: errors.slice(0, 10) };
  return { ok: true, data: { presbytery: { id: (p as Record<string, string>).id, name: (p as Record<string, string>).name }, categories, forms } };
}

type Fetcher = (url: string, init: { redirect: "manual"; signal: AbortSignal; headers: Record<string, string> }) => Promise<Response>;

/** 주소를 읽는다: 리다이렉트는 3회까지, 매번 https·공개 주소 검사, 전체 5초, 본문 2MB 상한. 실패하면 Error */
export async function fetchFormsJson(source: string, fetcher: Fetcher = (u, i) => fetch(u, i), timeoutMs = FETCH_TIMEOUT_MS): Promise<RemoteForms> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    let url = source;
    for (let hop = 0; ; hop++) {
      const bad = sourceProblem(url);
      if (bad) throw new Error(bad);
      const res = await fetcher(url, { redirect: "manual", signal: ctl.signal, headers: { "User-Agent": "church-template-forms/1", Accept: "application/json" } });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc || hop >= MAX_REDIRECTS) throw new Error("리다이렉트가 너무 많거나 올바르지 않습니다.");
        url = new URL(loc, url).toString();
        continue;
      }
      if (!res.ok) throw new Error(`응답 ${res.status}`);
      const len = Number(res.headers.get("content-length") ?? 0);
      if (len > MAX_BYTES) throw new Error("파일이 너무 큽니다(2MB 초과).");
      const reader = res.body?.getReader();
      if (!reader) throw new Error("본문이 없습니다.");
      const chunks: Uint8Array[] = []; let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_BYTES) { await reader.cancel(); throw new Error("파일이 너무 큽니다(2MB 초과)."); }
        chunks.push(value);
      }
      const buf = new Uint8Array(total); let off = 0;
      for (const c of chunks) { buf.set(c, off); off += c.byteLength; }
      let json: unknown;
      try { json = JSON.parse(new TextDecoder().decode(buf)); } catch { throw new Error("JSON 이 아닙니다."); }
      const r = parseForms(json);
      if (!r.ok) throw new Error(`형식 검증 실패: ${r.errors.join(" / ")}`);
      return r.data;
    }
  } finally { clearTimeout(timer); }
}

export type Cached = { at: number; data: RemoteForms };
export type CacheStore = { get(): Promise<Cached | undefined>; put(c: Cached): Promise<void> };
export type LoadResult = { state: "ok" | "stale"; data: RemoteForms; at: number } | { state: "unavailable" };

/**
 * 캐시 규칙(계약 §5.3): 5분 안이면 그대로, 그 뒤엔 마지막 성공본을 먼저 보여 주고 뒤에서 다시 읽는다(defer 가 있을 때).
 * 읽기에 실패하면 마지막 성공본을 7일까지 보여 주고, 없으면 unavailable.
 */
export async function loadForms(source: string, o: { store: CacheStore; now?: () => number; fetcher?: Fetcher; defer?: (p: Promise<unknown>) => void }): Promise<LoadResult> {
  const now = o.now ?? Date.now;
  const cached = await o.store.get().catch(() => undefined);
  const age = cached ? now() - cached.at : Infinity;
  if (cached && age < FRESH_MS) return { state: "ok", data: cached.data, at: cached.at };
  const refresh = async (): Promise<Cached> => { const c = { at: now(), data: await fetchFormsJson(source, o.fetcher) }; await o.store.put(c).catch(() => undefined); return c; };
  if (cached && age < STALE_MAX_MS && o.defer) { o.defer(refresh().catch(() => undefined)); return { state: "stale", data: cached.data, at: cached.at }; }
  try { const c = await refresh(); return { state: "ok", data: c.data, at: c.at }; }
  catch { return cached && age < STALE_MAX_MS ? { state: "stale", data: cached.data, at: cached.at } : { state: "unavailable" }; }
}

/** 화면용: 분류·검색(번호·제목)·쪽 나누기. 서식 사이트가 보내 준 순서(분류 → 번호)를 그대로 따른다 */
export function listRemote(d: RemoteForms, o: { category?: string; q?: string; page?: number; size?: number }) {
  const size = [10, 20, 30].includes(o.size ?? 0) ? (o.size as number) : 10;
  const needle = (o.q ?? "").toLowerCase().replace(/\s+/g, "");
  const all = d.forms.filter((f) => (!o.category || f.category === o.category) && (!needle || `${f.title}${f.code}`.toLowerCase().replace(/\s+/g, "").includes(needle)));
  const pageCount = Math.max(1, Math.ceil(all.length / size));
  const page = Math.min(Math.max(1, o.page ?? 1), pageCount);
  return { rows: all.slice((page - 1) * size, page * size), page, pageCount, total: all.length, size };
}

/** 운영용 캐시 저장소: Cloudflare 캐시(없는 환경에서는 메모리). 성공본은 7일 보관 */
export function workersCacheStore(source: string): CacheStore {
  const key = `https://forms-cache.invalid/${encodeURIComponent(source)}`;
  const c = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  return {
    async get() { const r = c ? await c.match(key) : undefined; return r ? (await r.json()) as Cached : undefined; },
    async put(v) { if (c) await c.put(key, new Response(JSON.stringify(v), { headers: { "Cache-Control": `public, max-age=${STALE_MAX_MS / 1000}` } })); },
  };
}
