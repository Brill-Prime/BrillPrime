import AsyncStorage from '@react-native-async-storage/async-storage';

import { getInitialRoute } from '../lib/initialRoute';
import {
  getOnboardingCompleted,
  saveOnboardingCompleted,
} from '../lib/onboardingStorage';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));

afterEach(() => {
  jest.restoreAllMocks();
});

describe('initial onboarding route', () => {
  it('shows onboarding when completion is false or unknown', () => {
    expect(getInitialRoute(false)).toBe('/onboarding/screen1');
    expect(getInitialRoute(null)).toBe('/onboarding/screen1');
  });

  it('routes returning users to the app entry', () => {
    expect(getInitialRoute(true)).toBe('/app-entry');
  });
});

describe('onboarding persistence', () => {
  it('stores the completion flag and reads it back', async () => {
    jest.mocked(AsyncStorage.setItem).mockResolvedValue();
    jest.mocked(AsyncStorage.getItem).mockResolvedValue('true');

    await expect(saveOnboardingCompleted()).resolves.toBe(true);
    expect(AsyncStorage.setItem).toHaveBeenCalledWith('onboardingCompleted', 'true');
    await expect(getOnboardingCompleted()).resolves.toBe(true);
  });

  it('defaults to showing onboarding when the storage read fails', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.mocked(AsyncStorage.getItem).mockRejectedValue(new Error('storage unavailable'));

    await expect(getOnboardingCompleted()).resolves.toBe(false);
  });

  it('keeps onboarding available when the storage write fails', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.mocked(AsyncStorage.setItem).mockRejectedValue(new Error('storage unavailable'));

    await expect(saveOnboardingCompleted()).resolves.toBe(false);
  });
});
