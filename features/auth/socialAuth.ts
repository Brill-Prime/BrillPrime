import * as WebBrowser from 'expo-web-browser';

import { authService, type SocialProvider } from './authService';

export async function startSocialAuth(
  provider: SocialProvider,
  redirectTo: string,
) {
  const { data, error } = await authService.signInWithOAuth(provider, redirectTo);
  if (error) {
    throw error;
  }
  if (!data.url) {
    throw new Error('Social sign-in could not be started.');
  }

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type === 'success') {
    const query = result.url.split('?')[1]?.split('#')[0] ?? '';
    const fragment = result.url.split('#')[1] ?? '';
    const callbackParams = new URLSearchParams(`${query}&${fragment}`);
    if (
      callbackParams.has('error') ||
      callbackParams.has('error_description')
    ) {
      throw new Error('Social sign-in could not be completed.');
    }
  }
  return result;
}
