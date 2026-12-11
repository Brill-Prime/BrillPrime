export const SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const SESSION_ACTIVITY_STORAGE_PREFIX = 'auth.lastActivityAt.';

export function getSessionActivityStorageKey(userId: string): string {
  return `${SESSION_ACTIVITY_STORAGE_PREFIX}${userId}`;
}

export function parseSessionActivityTimestamp(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) {
    return null;
  }

  const timestamp = Number(value);
  return Number.isSafeInteger(timestamp) && timestamp > 0 ? timestamp : null;
}

export function isSessionIdleExpired(
  lastActivityAt: number,
  now: number,
  timeoutMs = SESSION_IDLE_TIMEOUT_MS,
): boolean {
  return now - lastActivityAt >= timeoutMs;
}
