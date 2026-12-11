jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn().mockResolvedValue(true),
  isEnrolledAsync: jest.fn().mockResolvedValue(true),
  authenticateAsync: jest.fn().mockResolvedValue({ success: true }),
  supportedAuthenticationTypesAsync: jest.fn().mockResolvedValue([]),
  AuthenticationType: {
    FACIAL_RECOGNITION: 1,
    FINGERPRINT: 2,
    IRIS: 3,
  },
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue('false'),
  setItem: jest.fn().mockResolvedValue(undefined),
}));

import * as LocalAuthentication from 'expo-local-authentication';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { biometricService } from '../biometricService';

describe('BiometricService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('authenticates before enabling biometrics even while currently disabled', async () => {
    await biometricService.enableBiometric();

    expect(LocalAuthentication.authenticateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ promptMessage: 'Verify to enable biometric authentication' }),
    );
    expect(AsyncStorage.setItem).toHaveBeenCalledWith('biometricEnabled', 'true');
  });

  it('does not enable biometrics when verification is cancelled', async () => {
    (LocalAuthentication.authenticateAsync as jest.Mock).mockResolvedValueOnce({ success: false });

    await expect(biometricService.enableBiometric()).rejects.toThrow('Authentication failed');
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });
});
