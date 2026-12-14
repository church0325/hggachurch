/** Cloud Storage 구현. 객체 키 규칙(posts/…, site/…)은 이전과 같다. */
import { Storage } from "@google-cloud/storage";
import { GoogleAuth } from "google-auth-library";
import { Readable } from "node:stream";
import type { MediaObject, MediaStore } from "./store";

/** 에뮬레이터는 인증이 없으므로 요청을 그대로 보내는 가짜 인증(STORAGE_EMULATOR_HOST 가 있을 때만 쓴다) */
class NoAuth extends GoogleAuth {
  constructor(private readonly project?: string) { super(); }
  async getProjectId() { return this.project ?? "demo-project"; }
  async request(opts: any) { return opts.adapter(opts); }
}

export class StorageMedia implements MediaStore {
  private bucket;
  constructor(bucketName: string, projectId?: string) {
    // 운영: 서비스 계정(ADC)으로 연결. 에뮬레이터(STORAGE_EMULATOR_HOST)는 주소가 바뀌고 인증은 건너뛴다
    const emu = !!process.env.STORAGE_EMULATOR_HOST;
    this.bucket = new Storage({ projectId, ...(emu ? { authClient: new NoAuth(projectId) } : {}) }).bucket(bucketName);
  }
  async get(key: string, range?: { offset: number; length: number }): Promise<MediaObject | null> {
    const f = this.bucket.file(key);
    const [exists] = await f.exists();
    if (!exists) return null;
    const [meta] = await f.getMetadata();
    const stream = f.createReadStream(range ? { start: range.offset, end: range.offset + range.length - 1 } : undefined);
    return { body: Readable.toWeb(stream) as ReadableStream<Uint8Array>, size: Number(meta.size), contentType: meta.contentType ?? "application/octet-stream", etag: String(meta.etag ?? meta.md5Hash ?? "") ? `"${meta.md5Hash ?? meta.etag}"` : "" };
  }
  async head(key: string) {
    const f = this.bucket.file(key);
    const [exists] = await f.exists();
    if (!exists) return null;
    const [m] = await f.getMetadata();
    return { size: Number(m.size), contentType: m.contentType ?? "application/octet-stream", etag: `"${m.md5Hash ?? m.etag}"`, updated: new Date(m.updated ?? Date.now()) };
  }
  async put(key: string, body: ArrayBuffer | Uint8Array, contentType: string) {
    await this.bucket.file(key).save(Buffer.from(body instanceof Uint8Array ? body : new Uint8Array(body)), { contentType, resumable: true });
  }
  async delete(keys: string[]) { await Promise.all(keys.map((k) => this.bucket.file(k).delete({ ignoreNotFound: true }))); }
  async list(prefix: string) {
    const [files] = await this.bucket.getFiles({ prefix });
    return files.map((f) => ({ key: f.name, updated: new Date(f.metadata.updated ?? 0) }));
  }
}
