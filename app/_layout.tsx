import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { typography } from '../constants/theme';
import { FontAvailabilityContext } from '../lib/fontAvailability';
import { LaunchStatusContext } from '../lib/launchStatus';
import { getOnboardingCompleted } from '../lib/onboardingStorage';
import { HomeAuthProvider } from './_components/HomeAuthContext';

void SplashScreen.preventAutoHideAsync().catch((error: unknown) => {
  console.warn('Unable to keep the native splash screen visible.', error);
});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    [typography.fontFamily.regular]: require('../assets/fonts/Montserrat-Regular.ttf'),
    [typography.fontFamily.medium]: require('../assets/fonts/Montserrat-Medium.ttf'),
    [typography.fontFamily.semiBold]: require('../assets/fonts/Montserrat-SemiBold.ttf'),
    [typography.fontFamily.bold]: require('../assets/fonts/Montserrat-Bold.ttf'),
  });
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean | null>(null);

  useEffect(() => {
    if (fontError) {
      console.warn('Brand fonts failed to load; using system fonts.', fontError);
    }
  }, [fontError]);

  useEffect(() => {
    void getOnboardingCompleted().then(setOnboardingCompleted);
  }, []);

  const fontsReady = fontsLoaded || Boolean(fontError);
  const appReady = fontsReady && onboardingCompleted !== null;

  useEffect(() => {
    if (!appReady) {
      return;
    }

    void SplashScreen.hideAsync().catch((error: unknown) => {
      console.warn('Unable to hide the native splash screen.', error);
    });
  }, [appReady]);

  if (!appReady) {
    return null;
  }

  return (
    <FontAvailabilityContext.Provider value={fontsLoaded}>
      <LaunchStatusContext.Provider value={{ onboardingCompleted, setOnboardingCompleted }}>
        <HomeAuthProvider>
          <SafeAreaProvider>
            <StatusBar style="dark" />
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="index" />
              <Stack.Screen name="onboarding/screen1" />
              <Stack.Screen name="onboarding/screen2" />
              <Stack.Screen name="onboarding/screen3" />
              <Stack.Screen name="app-entry" />
              <Stack.Screen name="home/consumer" />
              <Stack.Screen name="home/merchant" />
              <Stack.Screen name="home/driver" />
              <Stack.Screen name="dashboard/consumer" />
              <Stack.Screen name="dashboard/merchant" />
              <Stack.Screen name="dashboard/driver" />
            </Stack>
          </SafeAreaProvider>
        </HomeAuthProvider>
      </LaunchStatusContext.Provider>
    </FontAvailabilityContext.Provider>
  );
}
