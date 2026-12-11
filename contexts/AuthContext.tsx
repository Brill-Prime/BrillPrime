import { AuthStatusProvider, useAuthStatus } from '../features/auth/authStatus';

export const AuthProvider = AuthStatusProvider;

export function useAuth() {
  const {
    initialized,
    profileReady,
    refreshAuthState,
    refreshProfile,
    role,
    session,
    signOut,
  } = useAuthStatus();
  const sessionUser = session?.user;
  const fullName = sessionUser?.user_metadata?.full_name;
  const [firstName, ...lastName] =
    typeof fullName === 'string' ? fullName.split(' ') : [];
  const phone = sessionUser?.user_metadata?.phone;

  return {
    user: sessionUser
      ? {
          id: sessionUser.id,
          email: sessionUser.email ?? '',
          role: role ?? '',
          firstName,
          lastName: lastName.join(' '),
          phone: typeof phone === 'string' ? phone : undefined,
        }
      : null,
    isAuthenticated: session !== null,
    isEmailVerificationPending: false,
    isLoading: !initialized || !profileReady,
    token: session?.access_token ?? null,
    role,
    merchantId: null,
    signOut,
    refreshUser: refreshProfile,
    refreshAuthState,
  };
}
