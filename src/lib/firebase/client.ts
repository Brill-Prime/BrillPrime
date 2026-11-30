import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  type Auth,
} from 'firebase/auth';
import { Platform } from 'react-native';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? '',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '',
};

const requiredConfig = [
  firebaseConfig.apiKey,
  firebaseConfig.authDomain,
  firebaseConfig.projectId,
  firebaseConfig.appId,
  firebaseConfig.messagingSenderId,
];

export const isFirebaseConfigured = requiredConfig.every(Boolean);

let firebaseAuth: Auth | null = null;

if (isFirebaseConfigured) {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

  if (Platform.OS === 'web') {
    firebaseAuth = getAuth(app);
  } else {
    try {
      // React Native persistence keeps the Firebase session across app restarts.
      // The require is intentional: this helper is supplied by Firebase's RN export.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { getReactNativePersistence } = require('firebase/auth') as {
        getReactNativePersistence: (storage: typeof AsyncStorage) => import('firebase/auth').Persistence;
      };

      firebaseAuth = initializeAuth(app, {
        persistence: getReactNativePersistence(AsyncStorage),
      });
    } catch (error) {
      // Fast refresh can re-run module initialization after Auth is already created.
      if (error instanceof Error && error.message.toLowerCase().includes('already initialized')) {
        firebaseAuth = getAuth(app);
      } else {
        throw error;
      }
    }
  }
}

export const auth = firebaseAuth;
