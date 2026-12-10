import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { createSecureAuthStorage } from '../lib/secureAuthStorage';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(),
    removeItem: jest.fn(),
  },
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

const secureValues = new Map<string, string>();
const legacyValues = new Map<string, string>();

describe('secure auth storage', () => {
  beforeEach(() => {
    secureValues.clear();
    legacyValues.clear();
    jest.clearAllMocks();

    jest.mocked(SecureStore.getItemAsync).mockImplementation(async (key) => {
      return secureValues.get(key) ?? null;
    });
    jest.mocked(SecureStore.setItemAsync).mockImplementation(
      async (key, value) => {
        secureValues.set(key, value);
      },
    );
    jest.mocked(SecureStore.deleteItemAsync).mockImplementation(async (key) => {
      secureValues.delete(key);
    });
    jest.mocked(AsyncStorage.getItem).mockImplementation(async (key) => {
      return legacyValues.get(key) ?? null;
    });
    jest.mocked(AsyncStorage.removeItem).mockImplementation(async (key) => {
      legacyValues.delete(key);
    });
  });

  it('stores oversized Unicode session values in bounded SecureStore chunks', async () => {
    const storage = createSecureAuthStorage();
    const value = `{"user":"${'😀'.repeat(1200)}"}`;

    await storage.setItem('auth-session', value);

    const manifest = secureValues.get('auth-session');
    expect(manifest).toMatch(/^__secure_auth_chunks_v1__:/);

    const chunkEntries = [...secureValues.entries()].filter(([key]) =>
      key.startsWith('auth-session.chunk.'),
    );
    expect(chunkEntries.length).toBeGreaterThan(1);
    for (const [, chunk] of chunkEntries) {
      expect(new TextEncoder().encode(chunk).length).toBeLessThanOrEqual(1800);
    }

    await expect(storage.getItem('auth-session')).resolves.toBe(value);
  });

  it('migrates oversized legacy sessions without losing them', async () => {
    const storage = createSecureAuthStorage();
    const value = `{"metadata":"${'é'.repeat(1800)}"}`;
    legacyValues.set('auth-session', value);

    await expect(storage.getItem('auth-session')).resolves.toBe(value);

    expect(secureValues.get('auth-session')).toMatch(
      /^__secure_auth_chunks_v1__:/,
    );
    expect(legacyValues.has('auth-session')).toBe(false);
    await expect(storage.getItem('auth-session')).resolves.toBe(value);
  });

  it('preserves a legacy session when migration to SecureStore fails', async () => {
    const storage = createSecureAuthStorage();
    const value = 'x'.repeat(4000);
    legacyValues.set('auth-session', value);
    jest
      .mocked(SecureStore.setItemAsync)
      .mockRejectedValueOnce(new Error('SecureStore write failed'));

    await expect(storage.getItem('auth-session')).rejects.toThrow(
      'SecureStore write failed',
    );

    expect(legacyValues.get('auth-session')).toBe(value);
    expect(secureValues.has('auth-session')).toBe(false);
  });

  it('keeps the existing session manifest if a chunked write fails', async () => {
    const storage = createSecureAuthStorage();
    secureValues.set('auth-session', 'previous-session');
    jest
      .mocked(SecureStore.setItemAsync)
      .mockRejectedValueOnce(new Error('SecureStore write failed'));

    await expect(
      storage.setItem('auth-session', 'x'.repeat(4000)),
    ).rejects.toThrow('SecureStore write failed');

    expect(secureValues.get('auth-session')).toBe('previous-session');
  });

  it('reports an incomplete chunked session instead of returning partial data', async () => {
    const storage = createSecureAuthStorage();
    secureValues.set('auth-session', '__secure_auth_chunks_v1__:generation:2');
    secureValues.set('auth-session.chunk.generation.0', 'partial');

    await expect(storage.getItem('auth-session')).rejects.toThrow(
      'The saved authentication session is incomplete.',
    );
  });
});
