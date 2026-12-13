/** 무압축(저장 방식) ZIP. 사진은 이미 압축돼 있어 다시 압축하지 않는다. 4GB 미만만(파일은 500MB 단위로 나눈다) */
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

const header = (size: number, fields: [number, number, 2 | 4][]) => {
  const out = new Uint8Array(size), v = new DataView(out.buffer);
  for (const [at, value, width] of fields) width === 2 ? v.setUint16(at, value, true) : v.setUint32(at, value, true);
  return out;
};
const UTF8 = 0x0800;
const DATE = 0x21; // 1980-01-01 (날짜는 manifest에 적는다)

export function zipParts(entries: { name: string; data: Uint8Array }[]): Uint8Array[] {
  const parts: Uint8Array[] = [], central: Uint8Array[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = new TextEncoder().encode(e.name), crc = crc32(e.data), n = e.data.length;
    const local = header(30, [[0, 0x04034b50, 4], [4, 20, 2], [6, UTF8, 2], [12, DATE, 2], [14, crc, 4], [18, n, 4], [22, n, 4], [26, name.length, 2]]);
    central.push(header(46, [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, UTF8, 2], [14, DATE, 2], [16, crc, 4], [20, n, 4], [24, n, 4], [28, name.length, 2], [42, offset, 4]]), name);
    parts.push(local, name, e.data);
    offset += 30 + name.length + n;
  }
  const size = central.reduce((s, c) => s + c.length, 0);
  const end = header(22, [[0, 0x06054b50, 4], [8, entries.length, 2], [10, entries.length, 2], [12, size, 4], [16, offset, 4]]);
  return [...parts, ...central, end];
}
