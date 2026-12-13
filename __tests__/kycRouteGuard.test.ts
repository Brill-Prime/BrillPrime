import { getGuardRedirect, isAuthorizedRole } from '../features/auth/routeGuard';

describe('KYC route guard', () => {
  const base = {
    hasSession: true,
    onboardingCompleted: true,
  };

  it('blocks consumers from KYC routes', () => {
    expect(getGuardRedirect('/kyc', {
      ...base,
      role: 'consumer',
      verificationStatus: 'not_required',
    })).toBe('/app-entry');
  });

  it('allows pending merchants and drivers on KYC routes', () => {
    expect(getGuardRedirect('/kyc', {
      ...base,
      role: 'merchant',
      verificationStatus: 'pending',
    })).toBeNull();
    expect(getGuardRedirect('/kyc/documents?type=identity', {
      ...base,
      role: 'driver',
      verificationStatus: 'pending',
    })).toBeNull();
  });

  it('blocks approved users from KYC routes', () => {
    expect(getGuardRedirect('/kyc/personal-info', {
      ...base,
      role: 'merchant',
      verificationStatus: 'approved',
    })).toBe('/app-entry');
  });

  it('only authorizes approved business roles', () => {
    expect(isAuthorizedRole('merchant', 'approved')).toBe(true);
    expect(isAuthorizedRole('driver', 'pending')).toBe(false);
    expect(isAuthorizedRole('consumer', 'approved')).toBe(false);
  });
});
