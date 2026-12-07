import { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { typography } from '../constants/theme';
import { FontAvailabilityContext } from '../lib/fontAvailability';
import { LaunchStatusContext } from '../lib/launchStatus';
import { getOnboardingCompleted } from '../lib/onboardingStorage';
import { AuthStatusProvider, useAuthStatus } from '../lib/authStatus';
import { getGuardRedirect } from '../lib/routeGuard';
import { AlertProvider } from '../components/AlertProvider';

void SplashScreen.preventAutoHideAsync().catch((error: unknown) => {
  console.warn('Unable to keep the native splash screen visible.', error);
});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    [typography.fontFamily.regular]: require('../assets/fonts/Montserrat-Regular.ttf'),
    [typography.fontFamily.medium]: require('../assets/fonts/Montserrat-Medium.ttf'),
    [typography.fontFamily.semiBold]: require('../assets/fonts/Montserrat-SemiBold.ttf'),
    [typography.fontFamily.bold]: require('../assets/fonts/Montserrat-Bold.ttf'),
    ...Ionicons.font,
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

  return (
    <FontAvailabilityContext.Provider value={fontsLoaded}>
      <LaunchStatusContext.Provider value={{ onboardingCompleted, setOnboardingCompleted }}>
        <AuthStatusProvider>
          <AlertProvider>
            <SafeAreaProvider>
              <AppNavigator
                fontsReady={fontsLoaded || Boolean(fontError)}
                onboardingCompleted={onboardingCompleted}
              />
            </SafeAreaProvider>
          </AlertProvider>
        </AuthStatusProvider>
      </LaunchStatusContext.Provider>
    </FontAvailabilityContext.Provider>
  );
}

function AppNavigator({
  fontsReady,
  onboardingCompleted,
}: {
  fontsReady: boolean;
  onboardingCompleted: boolean | null;
}) {
  const router = useRouter();
  const segments = useSegments();
  const { initialized, profileReady, session, role } = useAuthStatus();
  const appReady = fontsReady && onboardingCompleted !== null && initialized;
  const pathSegments = segments.filter((segment) => !segment.startsWith('('));
  const currentPath = pathSegments.length > 0 ? `/${pathSegments.join('/')}` : '/';
  const redirect =
    appReady && profileReady && currentPath !== '/'
      ? getGuardRedirect(currentPath, {
          hasSession: session !== null,
          onboardingCompleted: onboardingCompleted === true,
          role,
        })
      : null;

  useEffect(() => {
    if (!redirect) {
      return;
    }

    router.replace(redirect);
  }, [redirect, router]);

  useEffect(() => {
    if (!appReady || !profileReady || redirect) {
      return;
    }

    void SplashScreen.hideAsync().catch((error: unknown) => {
      console.warn('Unable to hide the native splash screen.', error);
    });
  }, [appReady, profileReady, redirect]);

  if (!appReady || redirect) {
    return null;
  }

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(onboarding)" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(app)" />
      </Stack>
    </>
  );
}
