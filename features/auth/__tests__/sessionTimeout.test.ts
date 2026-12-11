import {
  getSessionActivityStorageKey,
  isSessionIdleExpired,
  parseSessionActivityTimestamp,
  SESSION_IDLE_TIMEOUT_MS,
} from '../sessionTimeout';

describe('session inactivity timeout', () => {
  it('stores activity timestamps under a per-user key', () => {
    expect(getSessionActivityStorageKey('user-123')).toBe(
      'auth.lastActivityAt.user-123',
    );
  });

  it('accepts only positive integer timestamps', () => {
    expect(parseSessionActivityTimestamp('1700000000000')).toBe(1700000000000);
    expect(parseSessionActivityTimestamp(null)).toBeNull();
    expect(parseSessionActivityTimestamp('')).toBeNull();
    expect(parseSessionActivityTimestamp('not-a-timestamp')).toBeNull();
    expect(parseSessionActivityTimestamp('1.5')).toBeNull();
  });

  it('expires a session at the inactivity limit, but not before it', () => {
    const lastActivityAt = 1_700_000_000_000;

    expect(
      isSessionIdleExpired(
        lastActivityAt,
        lastActivityAt + SESSION_IDLE_TIMEOUT_MS - 1,
      ),
    ).toBe(false);
    expect(
      isSessionIdleExpired(
        lastActivityAt,
        lastActivityAt + SESSION_IDLE_TIMEOUT_MS,
      ),
    ).toBe(true);
  });
});
