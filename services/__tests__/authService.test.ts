jest.mock('../../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
      getUser: jest.fn(),
      signInWithPassword: jest.fn(),
      updateUser: jest.fn(),
    },
  },
}));

import { supabase } from '../../lib/supabase';
import { authService } from '../authService';

const mockAuth = supabase!.auth as unknown as {
  getSession: jest.Mock;
  getUser: jest.Mock;
  signInWithPassword: jest.Mock;
  updateUser: jest.Mock;
};

describe('Supabase auth service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns the active Supabase access token', async () => {
    mockAuth.getSession.mockResolvedValue({
      data: { session: { access_token: 'supabase-access-token' } },
      error: null,
    });

    await expect(authService.getToken()).resolves.toBe('supabase-access-token');
  });

  it('returns null when no Supabase session exists', async () => {
    mockAuth.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });

    await expect(authService.getToken()).resolves.toBeNull();
  });

  it('verifies the current password before updating it', async () => {
    mockAuth.getUser.mockResolvedValue({
      data: { user: { email: 'person@example.com' } },
      error: null,
    });
    mockAuth.signInWithPassword.mockResolvedValue({ error: null });
    mockAuth.updateUser.mockResolvedValue({ error: null });

    await authService.changePassword('old-password', 'new-password');

    expect(mockAuth.signInWithPassword).toHaveBeenCalledWith({
      email: 'person@example.com',
      password: 'old-password',
    });
    expect(mockAuth.updateUser).toHaveBeenCalledWith({ password: 'new-password' });
  });

  it('does not update the password if current-password verification fails', async () => {
    mockAuth.getUser.mockResolvedValue({
      data: { user: { email: 'person@example.com' } },
      error: null,
    });
    mockAuth.signInWithPassword.mockResolvedValue({
      error: new Error('Invalid credentials'),
    });

    await expect(authService.changePassword('wrong-password', 'new-password'))
      .rejects.toThrow('Invalid credentials');
    expect(mockAuth.updateUser).not.toHaveBeenCalled();
  });
});
