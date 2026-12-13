/** 브라우저에서 사진을 줄이고 WebP(안 되면 JPEG)로 바꿔 올린다. 서버는 이 결과를 믿지 않고 다시 검사한다 */
import { ICON_SIZES, iconLayout } from "../../src/lib/icons";

const MAX_ORIGINAL = 40 * 1024 * 1024;
export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

type Prepared = { blob: Blob; width: number; height: number };

async function decode(file: File): Promise<{ src: CanvasImageSource; w: number; h: number; close?: () => void }> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    return { src: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() };
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return { src: img, w: img.naturalWidth, h: img.naturalHeight };
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

const toBlob = (c: HTMLCanvasElement, type: string, q: number) => new Promise<Blob | null>((r) => c.toBlob(r, type, q));

export async function prepareImage(file: File, maxSide: number): Promise<Prepared> {
  if (!file.type.startsWith("image/")) throw new Error("사진 파일을 골라 주세요.");
  if (file.size > MAX_ORIGINAL) throw new Error("사진이 너무 큽니다(40MB 이하).");
  let d;
  try { d = await decode(file); } catch { throw new Error("이 사진을 열 수 없습니다. JPG, PNG, WebP 사진을 골라 주세요."); }
  try {
    for (const [scale, q] of [[1, 0.82], [1, 0.7], [0.75, 0.7], [0.5, 0.65]] as const) {
      const r = Math.min(1, (maxSide * scale) / Math.max(d.w, d.h));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(d.w * r));
      c.height = Math.max(1, Math.round(d.h * r));
      const ctx = c.getContext("2d");
      if (!ctx) throw new Error("이 기기에서는 사진을 줄일 수 없습니다.");
      ctx.drawImage(d.src, 0, 0, c.width, c.height);
      // WebP를 못 만드는 기기는 알아서 PNG로 돌려주므로 결과 형식을 확인하고 JPEG로 다시 만든다
      let blob = await toBlob(c, "image/webp", q);
      if (!blob || blob.type !== "image/webp") blob = await toBlob(c, "image/jpeg", q);
      if (blob && blob.size <= MAX_UPLOAD_BYTES) return { blob, width: c.width, height: c.height };
    }
  } finally {
    d.close?.();
  }
  throw new Error("사진을 충분히 줄이지 못했습니다. 다른 사진으로 시도해 주세요.");
}

export async function uploadImage(blob: Blob): Promise<string> {
  const res = await fetch("/api/admin/upload", { method: "POST", headers: { "content-type": blob.type }, body: blob });
  const j = (await res.json().catch(() => null)) as { ok?: boolean; path?: string; message?: string } | null;
  if (!res.ok || !j?.ok || !j.path) throw new Error(j?.message ?? "사진을 올리지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
  return j.path;
}

/** MP4 영상 그대로 올리기(진행률을 알려 준다). 줄이지 않는다 */
export function uploadVideo(file: File, onProgress: (pct: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", "/api/admin/upload?kind=video");
    x.setRequestHeader("content-type", "video/mp4");
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
    x.onerror = () => reject(new Error("영상을 올리지 못했습니다. 인터넷 연결을 확인해 주세요."));
    x.onload = () => {
      let j: { ok?: boolean; path?: string; message?: string } | null = null;
      try { j = JSON.parse(x.responseText); } catch { /* 아래에서 처리 */ }
      if (x.status >= 200 && x.status < 300 && j?.ok && j.path) resolve(j.path);
      else reject(new Error(j?.message ?? "영상을 올리지 못했습니다. 잠시 뒤 다시 시도해 주세요."));
    };
    x.send(file);
  });
}

/** 로고에서 탭·설치 아이콘을 만들어 올린다(docs/14). 가로로 긴 로고는 만들지 않고 false */
export async function uploadIcons(file: File, logoPath: string): Promise<boolean> {
  const d = await decode(file);
  try {
    for (const size of ICON_SIZES) {
      const l = iconLayout(size, d.w, d.h);
      if (!l) return false;
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const ctx = c.getContext("2d");
      if (!ctx) throw new Error("이 기기에서는 아이콘을 만들 수 없습니다.");
      if (l.background) { ctx.fillStyle = l.background; ctx.fillRect(0, 0, size, size); }
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(d.src, l.x, l.y, l.width, l.height);
      const blob = await toBlob(c, "image/png", 1);
      const res = blob && (await fetch(`/api/admin/upload?kind=icon&size=${size}&for=${encodeURIComponent(logoPath)}`, { method: "POST", headers: { "content-type": "image/png" }, body: blob }));
      if (!res || !res.ok) throw new Error("아이콘을 올리지 못했습니다.");
    }
    return true;
  } finally {
    d.close?.();
  }
}

/** 게시판 사진: 본 사진(긴 변 1600) + 목록용 작은 그림(긴 변 480)을 올리고 경로를 돌려준다 */
export async function uploadPostImage(file: File): Promise<string> {
  const post = async (blob: Blob, q: string) => {
    const res = await fetch(`/api/admin/upload?${q}`, { method: "POST", headers: { "content-type": blob.type }, body: blob });
    const j = (await res.json().catch(() => null)) as { ok?: boolean; path?: string; message?: string } | null;
    if (!res.ok || !j?.ok || !j.path) throw new Error(j?.message ?? "사진을 올리지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    return j.path;
  };
  const full = await prepareImage(file, 1600);
  const path = await post(full.blob, `kind=post&w=${full.width}&h=${full.height}`);
  try {
    const thumb = await prepareImage(file, 480);
    await post(thumb.blob, `kind=thumb&for=${encodeURIComponent(path)}`);
  } catch { /* 작은 그림이 없어도 본 사진으로 보여 준다 */ }
  return path;
}
