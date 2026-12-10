import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

type AuthStorage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

export function createSecureAuthStorage(): AuthStorage {
  if (Platform.OS === 'web') {
    return {
      getItem: (key) => AsyncStorage.getItem(key),
      setItem: (key, value) => AsyncStorage.setItem(key, value),
      removeItem: (key) => AsyncStorage.removeItem(key),
    };
  }

  return {
    async getItem(key) {
      const secureValue = await SecureStore.getItemAsync(key);
      if (secureValue !== null) {
        return secureValue;
      }

      const legacyValue = await AsyncStorage.getItem(key);
      if (legacyValue === null) {
        return null;
      }

      await SecureStore.setItemAsync(key, legacyValue);
      await AsyncStorage.removeItem(key);
      return legacyValue;
    },
    async setItem(key, value) {
      await SecureStore.setItemAsync(key, value);
      await AsyncStorage.removeItem(key);
    },
    async removeItem(key) {
      await SecureStore.deleteItemAsync(key);
      await AsyncStorage.removeItem(key);
    },
  };
}
