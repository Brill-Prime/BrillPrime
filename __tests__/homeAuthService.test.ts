import { signInForHomeRole, signUpForHomeRole } from '../lib/home/homeAuthService';

jest.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: jest.fn(),
      signUp: jest.fn(),
      signOut: jest.fn(),
    },
    from: jest.fn(),
  },
  isSupabaseConfigured: true,
}));

interface MockSupabaseClient {
  auth: {
    signInWithPassword: jest.Mock;
    signUp: jest.Mock;
    signOut: jest.Mock;
  };
  from: jest.Mock;
}

const mockSupabase = jest.requireMock('../lib/supabase').supabase as MockSupabaseClient;

function createProfileQuery(result: { data: { role: string } | null; error: { message: string } | null }) {
  const query = {
    select: jest.fn(),
    eq: jest.fn(),
    maybeSingle: jest.fn().mockResolvedValue(result),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  mockSupabase.from.mockReturnValue(query);
  return query;
}

describe('homeAuthService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('signs in only when the stored profile matches the selected role', async () => {
    const query = createProfileQuery({ data: { role: 'driver' }, error: null });
    mockSupabase.auth.signInWithPassword.mockResolvedValue({
      data: { user: { id: 'driver-id' } },
      error: null,
    });

    await expect(signInForHomeRole('driver', 'driver@example.com', 'password'))
      .resolves.toBeUndefined();
    expect(mockSupabase.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'driver@example.com',
      password: 'password',
    });
    expect(query.eq).toHaveBeenCalledWith('id', 'driver-id');
  });

  it('signs out and reports a role mismatch', async () => {
    createProfileQuery({ data: { role: 'merchant' }, error: null });
    mockSupabase.auth.signInWithPassword.mockResolvedValue({
      data: { user: { id: 'merchant-id' } },
      error: null,
    });
    mockSupabase.auth.signOut.mockResolvedValue({ error: null });

    await expect(signInForHomeRole('consumer', 'user@example.com', 'password'))
      .rejects.toThrow('This account is registered as merchant.');
    expect(mockSupabase.auth.signOut).toHaveBeenCalledTimes(1);
  });

  it('sends the selected role and profile fields as Supabase sign-up metadata', async () => {
    mockSupabase.auth.signUp.mockResolvedValue({
      data: { user: { id: 'new-user' }, session: null },
      error: null,
    });

    await expect(signUpForHomeRole('consumer', ' user@example.com ', 'password', 'Alex Doe', ' 555 '))
      .resolves.toEqual({ confirmationRequired: true });
    expect(mockSupabase.auth.signUp).toHaveBeenCalledWith({
      email: 'user@example.com',
      password: 'password',
      options: {
        data: { role: 'consumer', full_name: 'Alex Doe', phone: '555' },
      },
    });
  });
});
