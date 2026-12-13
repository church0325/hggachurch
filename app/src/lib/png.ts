/** 설치 아이콘용 아주 작은 PNG 생성기(글꼴·이미지 라이브러리 없이): 대표 색 바탕에 십자가. Workers·Node 모두에서 동작(CompressionStream) */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const u32 = (n: number) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const cat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const chunk = (type: string, data: Uint8Array) => { const t = new TextEncoder().encode(type); return cat(u32(data.length), t, data, u32(crc32(cat(t, data)))); };

export const hexToRgb = (hex: string): [number, number, number] => {
  const n = hex.replace("#", ""); const f = n.length === 3 ? n.replace(/./g, "$&$&") : n;
  return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)) as [number, number, number];
};

/** size×size 아이콘의 픽셀 색(바탕 bg, 십자가 fg). 십자가는 가운데 60% 안에만 그려 둥근/마스크 아이콘에도 잘리지 않는다 */
export function iconPixels(size: number, bg: [number, number, number], fg: [number, number, number]): Uint8Array {
  const raw = new Uint8Array((size * 3 + 1) * size);
  const vx0 = size * 0.44, vx1 = size * 0.56, vy0 = size * 0.2, vy1 = size * 0.8;
  const hx0 = size * 0.3, hx1 = size * 0.7, hy0 = size * 0.36, hy1 = size * 0.48;
  for (let y = 0; y < size; y++) {
    const row = y * (size * 3 + 1); raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const on = (x >= vx0 && x < vx1 && y >= vy0 && y < vy1) || (x >= hx0 && x < hx1 && y >= hy0 && y < hy1);
      const c = on ? fg : bg; const o = row + 1 + x * 3; raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2];
    }
  }
  return raw;
}

export async function makeIconPng(size: number, bgHex: string, fgHex: string): Promise<Uint8Array> {
  const raw = iconPixels(size, hexToRgb(bgHex), hexToRgb(fgHex));
  const zipped = new Uint8Array(await new Response(new Blob([raw as BlobPart]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  const ihdr = cat(u32(size), u32(size), new Uint8Array([8, 2, 0, 0, 0]));
  return cat(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zipped), chunk("IEND", new Uint8Array(0)));
}
