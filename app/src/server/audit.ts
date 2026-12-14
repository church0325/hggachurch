import { C } from "../db/schema";
import { newId, stamp } from "./clock";
import type { Store } from "./store";

/** 감사 기록 한 줄. 실패해도 본 작업을 막지 않는다 */
export async function audit(db: Store, userId: string | null, action: string, target?: string | null, detail?: unknown): Promise<void> {
  try { await db.set(C.auditLog, newId(), { userId, action, target: target ?? null, detail: detail ?? null, at: stamp() }); } catch {}
}
