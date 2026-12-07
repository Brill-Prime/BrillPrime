import * as WebBrowser from 'expo-web-browser';
import { authService } from '../features/auth/authService';
import { startSocialAuth } from '../features/auth/socialAuth';

jest.mock('expo-web-browser', () => ({
  openAuthSessionAsync: jest.fn(),
}));
jest.mock('../features/auth/authService', () => ({
  authService: {
    signInWithOAuth: jest.fn(),
  },
}));

describe('social auth browser flow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('starts provider OAuth with the same app callback used by the browser session', async () => {
    const providerUrl = 'https://project.supabase.co/auth/v1/authorize';
    const redirectTo = 'brillprime://auth/signin?role=consumer';
    const result = { type: 'success' as const, url: redirectTo };
    jest.mocked(authService.signInWithOAuth).mockResolvedValue({
      data: { provider: 'google', url: providerUrl },
      error: null,
    });
    jest.mocked(WebBrowser.openAuthSessionAsync).mockResolvedValue(result);

    await expect(startSocialAuth('google', redirectTo)).resolves.toEqual(result);

    expect(authService.signInWithOAuth).toHaveBeenCalledWith('google', redirectTo);
    expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalledWith(
      providerUrl,
      redirectTo,
    );
  });

  it('rejects provider callback errors without surfacing provider details', async () => {
    const providerUrl = 'https://project.supabase.co/auth/v1/authorize';
    const redirectTo = 'brillprime://auth/signin?role=consumer';
    jest.mocked(authService.signInWithOAuth).mockResolvedValue({
      data: { provider: 'google', url: providerUrl },
      error: null,
    });
    jest.mocked(WebBrowser.openAuthSessionAsync).mockResolvedValue({
      type: 'success',
      url: `${redirectTo}&error=access_denied&error_description=private+provider+detail`,
    });

    await expect(startSocialAuth('google', redirectTo)).rejects.toThrow(
      'Social sign-in could not be completed.',
    );
  });
});
