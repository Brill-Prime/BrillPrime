import { supabase } from '../lib/supabase';
import { authService, isAuthConfigured } from '../features/auth/authService';

jest.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: jest.fn(),
      startAutoRefresh: jest.fn(),
      stopAutoRefresh: jest.fn(),
      signOut: jest.fn(),
      resetPasswordForEmail: jest.fn(),
      updateUser: jest.fn(),
      verifyOtp: jest.fn(),
    },
    functions: {
      invoke: jest.fn(),
    },
  },
}));

function getMockClient() {
  if (!supabase) {
    throw new Error('Expected the mocked Supabase client to be configured.');
  }
  return supabase;
}

describe('auth service boundary', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('delegates password sign-in to the configured Supabase client', async () => {
    const client = getMockClient();

    await authService.signInWithPassword('person@example.com', 'password');

    expect(isAuthConfigured()).toBe(true);
    expect(jest.mocked(client.auth.signInWithPassword)).toHaveBeenCalledWith({
      email: 'person@example.com',
      password: 'password',
    });
  });

  it('completes signup through the trusted role-assignment function', async () => {
    const client = getMockClient();

    await authService.completeSignup('driver');

    expect(jest.mocked(client.functions.invoke)).toHaveBeenCalledWith(
      'complete-signup',
      { body: { role: 'driver' } },
    );
  });

  it('starts and stops automatic token refresh through the Supabase client', async () => {
    const client = getMockClient();

    await authService.startAutoRefresh();
    await authService.stopAutoRefresh();

    expect(jest.mocked(client.auth.startAutoRefresh)).toHaveBeenCalledTimes(1);
    expect(jest.mocked(client.auth.stopAutoRefresh)).toHaveBeenCalledTimes(1);
  });

  it('requests Supabase global-session sign-out', async () => {
    const client = getMockClient();

    await authService.signOut();

    expect(jest.mocked(client.auth.signOut)).toHaveBeenCalledWith({
      scope: 'global',
    });
  });

  it('supports clearing the local session when global sign-out is unavailable', async () => {
    const client = getMockClient();

    await authService.signOut('local');

    expect(jest.mocked(client.auth.signOut)).toHaveBeenCalledWith({
      scope: 'local',
    });
  });

  it('sends password reset emails to the app recovery redirect', async () => {
    const client = getMockClient();
    const redirectTo = 'brillprime://auth/reset-password?flow=password-reset';

    await authService.resetPasswordForEmail('person@example.com', redirectTo);

    expect(jest.mocked(client.auth.resetPasswordForEmail)).toHaveBeenCalledWith(
      'person@example.com',
      { redirectTo },
    );
  });

  it('updates the password through the authenticated Supabase session', async () => {
    const client = getMockClient();

    await authService.updatePassword('new-password');

    expect(jest.mocked(client.auth.updateUser)).toHaveBeenCalledWith({
      password: 'new-password',
    });
  });

  it('verifies a signup email OTP with the normalized email and signup type', async () => {
    const client = getMockClient();

    await authService.verifySignupOtp('person@example.com', '123456');

    expect(jest.mocked(client.auth.verifyOtp)).toHaveBeenCalledWith({
      email: 'person@example.com',
      token: '123456',
      type: 'signup',
    });
  });
});
