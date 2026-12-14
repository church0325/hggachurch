/**
 * 잠금 정책(회의 C·M2 결정): PIN 5회 연속 실패 → 15분 잠금. 성공하면 실패 횟수 초기화.
 * 계정이 하나뿐이라 잠금도 전체에 걸린다. 공격자는 15분에 5번밖에 시도하지 못한다:
 * 6자리(100만 가지) 전수 조사 최악 약 2,083일, 평균 약 1,042일.
 * 대가: 공격자가 계속 시도하면 관리자도 로그인하지 못한다(서비스 거부). 로그로 확인하고 개발자가 pnpm reset-pin 으로 해제.
 */
export const MAX_FAILS = 5;
export const LOCK_MINUTES = 15;

export type LockState = { pinFails: number; lockedUntil: string | null };

export function isLocked(s: LockState, now = Date.now()): boolean {
  return !!s.lockedUntil && Date.parse(s.lockedUntil) > now;
}

export function minutesLeft(s: LockState, now = Date.now()): number {
  return s.lockedUntil ? Math.max(1, Math.ceil((Date.parse(s.lockedUntil) - now) / 60_000)) : 0;
}

/** 실패 1회를 반영한 새 상태 */
export function afterFailure(s: LockState, now = Date.now()): LockState {
  const fails = s.pinFails + 1;
  if (fails >= MAX_FAILS) return { pinFails: 0, lockedUntil: new Date(now + LOCK_MINUTES * 60_000).toISOString() };
  return { pinFails: fails, lockedUntil: s.lockedUntil };
}

export const afterSuccess = (): LockState => ({ pinFails: 0, lockedUntil: null });

/** 전수 조사 최악 일수 (문서·테스트용) */
export const worstCaseDays = (space = 1_000_000) => (space / MAX_FAILS) * (LOCK_MINUTES / 60 / 24);
