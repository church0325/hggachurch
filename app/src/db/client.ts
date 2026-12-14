/**
 * 서버가 쓰는 저장소·환경 접근점. 앱 코드는 여기서만 얻는다.
 * - 운영/에뮬레이터: Firestore + Cloud Storage(FIREBASE_PROJECT 또는 GOOGLE_CLOUD_PROJECT 필요)
 * - STORE=memory: 프로세스 안 메모리(빠른 화면 확인용, 재시작하면 사라짐)
 */
import type { MediaStore, Store } from "../server/store";

type Globals = { __store?: Store; __media?: MediaStore };
const g = globalThis as unknown as Globals;

export const projectId = () => process.env.FIREBASE_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT;
export const bucketName = () => process.env.STORAGE_BUCKET || (projectId() ? `${projectId()}.firebasestorage.app` : undefined);

export async function getDb(): Promise<Store> {
  if (g.__store) return g.__store;
  if (process.env.STORE === "memory") {
    const { MemoryStore } = await import("../server/memory-store");
    return (g.__store = new MemoryStore());
  }
  const id = projectId();
  if (!id) throw new Error("FIREBASE_PROJECT(또는 GOOGLE_CLOUD_PROJECT) 환경변수가 없습니다");
  const { FirestoreStore } = await import("../server/firestore-store");
  return (g.__store = new FirestoreStore(id));
}

export async function getMedia(): Promise<MediaStore> {
  if (g.__media) return g.__media;
  if (process.env.STORE === "memory") {
    const { MemoryMedia } = await import("../server/memory-store");
    return (g.__media = new MemoryMedia());
  }
  const bucket = bucketName();
  if (!bucket) throw new Error("STORAGE_BUCKET 환경변수가 없습니다");
  const { StorageMedia } = await import("../server/storage-media");
  return (g.__media = new StorageMedia(bucket, projectId()));
}

/** 비밀값·공개 키. 배포에서는 Secret Manager 가 환경변수로 넣어 준다 */
export async function getEnv() {
  return {
    SESSION_SECRET: process.env.SESSION_SECRET,
    PIN_PEPPER: process.env.PIN_PEPPER,
    VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
  };
}
