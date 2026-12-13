"use client";
import { useCallback, useEffect, useState } from "react";
import type { collectBackup } from "../../src/lib/backup";
import { buildArchive, planParts } from "../../src/lib/backup-archive";

type Listing = Awaited<ReturnType<typeof collectBackup>> & { church: string };

async function loadListing(): Promise<Listing> {
  const res = await fetch("/api/admin/backup", { cache: "no-store" });
  if (res.status === 401) throw new Error("로그인이 끝났습니다. 다시 로그인해 주세요.");
  if (!res.ok) throw new Error("목록을 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
  return res.json();
}

async function fetchFile(key: string) {
  // 노회 서식 파일(files/…)은 공개 주소가 없어 관리자 전용 경로로 받는다
  const res = await fetch(key.startsWith("files/") ? `/api/admin/backup-file?key=${encodeURIComponent(key)}` : `/media/${key}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

function save(name: string, parts: Uint8Array[]) {
  const url = URL.createObjectURL(new Blob(parts as BlobPart[], { type: "application/zip" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const size = (n: number) => (n >= 1024 * 1024 ? `약 ${Math.round(n / 1024 / 1024)}MB` : "1MB 미만");

export function BackupPanel() {
  const [list, setList] = useState<Listing | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const refresh = useCallback(() => loadListing().then(setList).catch((e: Error) => setMsg({ ok: false, text: e.message })), []);
  useEffect(() => { refresh(); }, [refresh]);

  /** year가 없으면 기본 자료 */
  async function download(year?: string) {
    setMsg(null);
    setBusy("준비 중…");
    try {
      const fresh = await loadListing(); // 누른 시점의 내용을 담는다
      setList(fresh);
      const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" }).replaceAll("-", "");
      const files = year ? (fresh.years.find((y) => y.year === year)?.files ?? []) : [...fresh.siteKeys, ...(fresh.docKeys ?? [])].map((key) => ({ key, bytes: 0 }));
      const chunks = year ? planParts(files) : [files];
      const missing: string[] = [];
      for (const [i, chunk] of chunks.entries()) {
        const part = chunks.length > 1 ? `${i + 1}부 ` : "";
        const out = await buildArchive({
          manifest: { format: 1, church: fresh.church, kind: year ? "photos" : "base", year, part: i + 1, parts: chunks.length, createdAt: new Date().toISOString() },
          data: year ? undefined : { tables: fresh.tables },
          keys: chunk.map((f) => f.key),
          fetchFile,
          onProgress: (done, total) => setBusy(`${part}${done}/${total}`),
        });
        missing.push(...out.missing);
        save(`backup-${fresh.church}-${year ? `photos-${year}` : "base"}-${day}${chunks.length > 1 ? `-${i + 1}부` : ""}.zip`, out.parts);
      }
      const saved = `파일 ${chunks.length}개를 저장했습니다. 내려받기 폴더에 ${chunks.length}개가 모두 있는지 확인해 주세요.`;
      setMsg({ ok: !missing.length, text: missing.length ? `${saved} 다만 사진 ${missing.length}장 빠짐(저장소에 없습니다). 개발자에게 알려 주세요: ${missing.join(", ")}` : saved });
    } catch (e) {
      setMsg({ ok: false, text: `${(e as Error).message} 파일을 만들지 않았거나 일부만 저장됐습니다. 다시 눌러 주세요.` });
    } finally {
      setBusy("");
    }
  }

  return (
    <section aria-busy={!!busy}>
      {msg && <p className={msg.ok ? "adm-ok" : "eu-err"} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
      {busy && <p role="status"><strong>받는 중 {busy}</strong> — 끝날 때까지 이 화면을 닫지 마세요.</p>}
      {!list ? <p className="muted">불러오는 중…</p> : (
        <ul className="adm-list">
          <li>
            <div className="adm-item"><strong>기본 자료</strong><span>글 {list.counts.posts}건 · 설정 · 페이지 사진 {list.counts.siteImages}장 (먼저 받으세요)</span></div>
            <button type="button" disabled={!!busy} onClick={() => download()} aria-label="기본 자료 내려받기">내려받기</button>
          </li>
          {list.years.map((y) => (
            <li key={y.year}>
              <div className="adm-item"><strong>{y.year}년 사진</strong><span>{y.files.length}개 파일 · {size(y.bytes)} · 마지막 변경 {new Date(y.lastChanged).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })}</span></div>
              <button type="button" disabled={!!busy} onClick={() => download(y.year)} aria-label={`${y.year}년 사진 내려받기`}>내려받기</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
