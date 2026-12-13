export type UserRole = 'consumer' | 'merchant' | 'driver';
export type VerificationStatus = 'not_required' | 'pending' | 'approved';

export type GuardDestination =
  | '/onboarding/screen1'
  | '/auth/role-selection'
  | '/auth/verification-pending'
  | '/app-entry'
  | '/profile';

export interface GuardState {
  hasSession: boolean;
  onboardingCompleted: boolean;
  role: UserRole | null;
  verificationStatus?: VerificationStatus | null;
}

export function isUserRole(value: unknown): value is UserRole {
  return value === 'consumer' || value === 'merchant' || value === 'driver';
}

function isPendingBusinessRole(
  role: UserRole | null,
  verificationStatus: VerificationStatus | null | undefined,
): boolean {
  return (
    (role === 'merchant' || role === 'driver') &&
    verificationStatus === 'pending'
  );
}

export function getGuardDestination({
  hasSession,
  onboardingCompleted,
  role,
  verificationStatus,
}: GuardState): GuardDestination {
  if (
    hasSession &&
    (isAuthorizedRole(role, verificationStatus) ||
      isPendingBusinessRole(role, verificationStatus))
  ) {
    return '/app-entry';
  }

  if (hasSession && role && (role === 'merchant' || role === 'driver')) {
    return '/auth/verification-pending';
  }

  if (!hasSession && !onboardingCompleted) {
    return '/onboarding/screen1';
  }

  return '/auth/role-selection';
}

export function isAuthorizedRole(
  role: UserRole | null,
  verificationStatus: VerificationStatus | null | undefined,
): boolean {
  if (role === 'consumer') {
    return verificationStatus === 'not_required';
  }
  return (
    (role === 'merchant' || role === 'driver') &&
    verificationStatus === 'approved'
  );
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

  const isProfileRoute = currentPath === '/profile' || currentPath.startsWith('/profile/');
  const isConsumerShoppingRoute =
    currentPath === '/cart' ||
    currentPath.startsWith('/cart/') ||
    currentPath === '/commodity' ||
    currentPath.startsWith('/commodity/');
  const isConsumerOrderRoute = [
    '/order',
    '/order/index',
    '/checkout',
    '/checkout/index',
    '/checkout/confirmation',
    '/checkout/order-preview',
    '/orders',
    '/orders/consumer-orders',
    '/orders/order-details',
    '/orders/order-tracking',
    '/orders/cancel-order',
    '/orders/change-address',
    '/orders/report-issue',
  ].includes(currentPath);
  const isMerchantOrderRoute = currentPath === '/merchant/order-management';
  const isCommunicationRoute =
    currentPath === '/messages' ||
    currentPath.startsWith('/messages/') ||
    currentPath === '/chat' ||
    currentPath.startsWith('/chat/');
  const isSupportRoute =
    currentPath === '/support' || currentPath.startsWith('/support/');
  const isDriverOrderRoute = [
    '/orders/driver-orders',
    '/orders/driver-order-preview',
    '/orders/order-details',
    '/orders/order-tracking',
  ].includes(currentPath);
  if (state.hasSession && state.role && isProfileRoute) {
    if (currentPath === '/profile/edit' && state.role !== 'merchant') {
      return '/profile';
    }
    if (currentPath === '/profile/consumer-edit' && state.role === 'merchant') {
      return '/profile';
    }
  }

  const isKycRoute =
    currentPath === '/kyc' ||
    currentPath === '/kyc/personal-info' ||
    currentPath.startsWith('/kyc/documents');

  if (state.hasSession && state.role === 'consumer') {
    if (isKycRoute) {
      return '/app-entry';
    }
  }

  if (state.hasSession && isAuthorizedRole(state.role, state.verificationStatus)) {
    if (isKycRoute) {
      return '/app-entry';
    }
    const isRoleExperienceRoute =
      /^\/(home|dashboard)\/(consumer|merchant|driver)$/.test(currentPath);
    const isFeatureRoute =
      currentPath === '/settings' ||
      currentPath.startsWith('/settings/') ||
      currentPath === '/favorites' ||
      currentPath.startsWith('/favorites/') ||
      currentPath === '/notifications' ||
      currentPath.startsWith('/notifications/') ||
      isCommunicationRoute ||
      isSupportRoute;
    const isSearchRoute =
      currentPath === '/search' ||
      currentPath.startsWith('/search/');
    const isRoleOrderRoute =
      (state.role === 'consumer' && isConsumerOrderRoute) ||
      (state.role === 'merchant' && isMerchantOrderRoute) ||
      (state.role === 'driver' && isDriverOrderRoute);
    return currentPath === '/app-entry' ||
      isRoleExperienceRoute ||
      isProfileRoute ||
      isFeatureRoute ||
      isSearchRoute ||
      isRoleOrderRoute ||
      (state.role === 'consumer' && isConsumerShoppingRoute)
      ? null
      : '/app-entry';
  }

  if (
    state.hasSession &&
    state.role &&
    (state.role === 'merchant' || state.role === 'driver')
  ) {
    if (isPendingBusinessRole(state.role, state.verificationStatus)) {
      if (isKycRoute) {
        return null;
      }
      if (state.role === 'driver' && currentPath === '/orders/driver-orders') {
        return null;
      }
      if (
        isConsumerShoppingRoute ||
        isConsumerOrderRoute ||
        isMerchantOrderRoute ||
        isDriverOrderRoute ||
        isCommunicationRoute ||
        isSupportRoute
      ) {
        return '/app-entry';
      }
      return currentPath.startsWith('/auth/') ||
        currentPath.startsWith('/onboarding/')
        ? '/app-entry'
        : null;
    }

    return currentPath === '/auth/verification-pending'
      ? null
      : '/auth/verification-pending';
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
