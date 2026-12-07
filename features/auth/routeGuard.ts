export type UserRole = 'consumer' | 'merchant' | 'driver';

export type GuardDestination =
  | '/onboarding/screen1'
  | '/auth/role-selection'
  | '/app-entry';

export interface GuardState {
  hasSession: boolean;
  onboardingCompleted: boolean;
  role: UserRole | null;
}

export function isUserRole(value: unknown): value is UserRole {
  return value === 'consumer' || value === 'merchant' || value === 'driver';
}

export function getGuardDestination({
  hasSession,
  onboardingCompleted,
  role,
}: GuardState): GuardDestination {
  if (hasSession && role) {
    return '/app-entry';
  }

  if (!hasSession && !onboardingCompleted) {
    return '/onboarding/screen1';
  }

  return '/auth/role-selection';
}

export function getGuardRedirect(
  currentPath: string,
  state: GuardState,
): GuardDestination | null {
  if (currentPath === '/' || currentPath === '/index') {
    return null;
  }

  if (currentPath === '/auth/reset-password') {
    return null;
  }

  if (state.hasSession && state.role) {
    return currentPath === '/app-entry' ? null : '/app-entry';
  }

  if (state.hasSession) {
    return currentPath === '/auth/role-selection'
      ? null
      : '/auth/role-selection';
  }

  if (!state.onboardingCompleted) {
    return currentPath.startsWith('/onboarding/')
      ? null
      : '/onboarding/screen1';
  }

  if (currentPath.startsWith('/auth/')) {
    return null;
  }

  return '/auth/role-selection';
}
