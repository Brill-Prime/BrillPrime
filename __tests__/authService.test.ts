import { supabase } from '../lib/supabase';
import { authService, isAuthConfigured } from '../features/auth/authService';

jest.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: jest.fn(),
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
});
