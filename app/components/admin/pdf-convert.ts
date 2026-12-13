/** 주보 PDF를 브라우저에서 쪽마다 WebP로 바꿔 올린다(회의 B: 1600px·0.75, 원본 PDF는 저장하지 않음). 서버는 사진과 같은 검사를 한다 */
export const PDF_MAX_MB = 30;
const SERVER_MAX = 3 * 1024 * 1024;

export type PdfOpts = { width: number; quality: number; maxPages: number };
export type Uploaded = { path: string };

const pdfError = (e: unknown) => {
  const n = (e as { name?: string }).name;
  return new Error(n === "PasswordException" ? "암호가 걸린 PDF입니다. 암호를 해제한 뒤 올려 주세요." : n === "InvalidPDFException" ? "손상되었거나 읽을 수 없는 PDF입니다." : "PDF를 열 수 없습니다.");
};

const toBlob = (c: HTMLCanvasElement, q: number) =>
  new Promise<Blob | null>((r) => c.toBlob((b) => r(b && b.type === "image/webp" ? b : null), "image/webp", q));

async function encode(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  for (const q of [quality, quality - 0.1, quality - 0.2, 0.5]) {
    const b = await toBlob(canvas, Math.max(0.4, q));
    if (b && b.size <= SERVER_MAX) return b;
    if (!b) { // WebP를 못 만드는 기기는 JPEG로
      const j = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", Math.max(0.4, q)));
      if (j && j.size <= SERVER_MAX) return j;
    }
  }
  throw new Error("쪽 이미지가 너무 큽니다. 더 작은 PDF로 시도해 주세요.");
}

async function post(blob: Blob, q: string): Promise<string> {
  let lastMsg = "네트워크 연결을 확인한 뒤 다시 시도해 주세요. (올리던 쪽은 글에 붙지 않았습니다)";
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`/api/admin/upload?${q}`, { method: "POST", headers: { "content-type": blob.type }, body: blob });
      const j = (await res.json().catch(() => null)) as { ok?: boolean; path?: string; message?: string } | null;
      if (res.ok && j?.ok && j.path) return j.path;
      if (res.status < 500) throw new Error(j?.message ?? "사진을 올리지 못했습니다.");
      lastMsg = j?.message ?? "서버가 잠시 응답하지 않습니다.";
    } catch (e) {
      if (e instanceof Error && e.message !== "Failed to fetch" && !/network|load failed/i.test(e.message)) throw e; // 서버가 거절한 것은 재시도하지 않음
    }
    await new Promise((r) => setTimeout(r, 800 * attempt));
  }
  throw new Error(lastMsg);
}

/** 쪽마다 그려서 올리고, 올린 사진 경로를 순서대로 돌려준다. 실패하면 오류(이미 올린 쪽은 24시간 뒤 자동 정리) */
export async function convertAndUploadPdf(file: File, opts: PdfOpts, progress: (msg: string) => void): Promise<string[]> {
  if (file.size > PDF_MAX_MB * 1024 * 1024) throw new Error(`파일이 ${PDF_MAX_MB}MB를 넘습니다.`);
  const buf = new Uint8Array(await file.arrayBuffer());
  if (String.fromCharCode(...buf.slice(0, 4)) !== "%PDF") throw new Error("PDF 파일이 아닙니다.");
  progress("PDF를 여는 중…");
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({ data: buf });
  try {
    let doc;
    try { doc = await task.promise; } catch (e) { throw pdfError(e); }
    if (doc.numPages > opts.maxPages) throw new Error(`${doc.numPages}쪽입니다. ${opts.maxPages}쪽까지만 올릴 수 있습니다.`);
    const paths: string[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      progress(`${p}/${doc.numPages}쪽 변환·업로드 중…`);
      const page = await doc.getPage(p);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: opts.width / base.width });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
      try {
        await page.render({ canvas, viewport }).promise;
        const blob = await encode(canvas, opts.quality);
        const path = await post(blob, `kind=post&w=${canvas.width}&h=${canvas.height}`);
        if (p === 1) { // 목록용 작은 그림(폭 400, 첫 쪽만)
          const tc = document.createElement("canvas");
          tc.width = 400; tc.height = Math.max(1, Math.round((400 * canvas.height) / canvas.width));
          tc.getContext("2d")?.drawImage(canvas, 0, 0, tc.width, tc.height);
          const tb = await toBlob(tc, 0.7);
          if (tb) { try { await post(tb, `kind=thumb&for=${encodeURIComponent(path)}`); } catch { /* 작은 그림이 없어도 본 사진으로 보임 */ } }
        }
        paths.push(path);
      } finally { canvas.width = 0; canvas.height = 0; page.cleanup(); }
    }
    return paths;
  } finally { await task.destroy(); }
}
