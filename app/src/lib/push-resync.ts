const KEY = "push-synced";

/**
 * 서버에서 구독이 지워졌는데 기기에는 남아 "켜짐"으로 보이는 상태를 고친다: 앱을 열 때(창마다 한 번) 다시 알린다.
 * 푸시 서비스에서 이미 만료된 주소는 다음 발송 때 다시 지워진다(그때는 알림을 껐다 켜야 한다).
 */
export async function resyncSubscription(
  sub: { toJSON(): unknown } | null | undefined,
  post: typeof fetch,
  seen: { getItem(k: string): string | null; setItem(k: string, v: string): void },
): Promise<boolean> {
  if (!sub || seen.getItem(KEY)) return false;
  const res = await post("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
  if (res.ok) seen.setItem(KEY, "1");
  return res.ok;
}
