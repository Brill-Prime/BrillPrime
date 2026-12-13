import { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Font from 'expo-font';
import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { typography } from '../constants/theme';
import {
  FontAvailabilityContext,
  IconFontAvailabilityContext,
} from '../lib/fontAvailability';
import { LaunchStatusContext } from '../lib/launchStatus';
import { getOnboardingCompleted } from '../lib/onboardingStorage';
import { AuthStatusProvider, useAuthStatus } from '../features/auth/authStatus';
import { getGuardRedirect } from '../features/auth/routeGuard';
import { AlertProvider } from '../components/AlertProvider';
import { HomeAuthProvider } from '../lib/home/HomeAuthContext';
import { FeatureDataProvider } from '../contexts/FeatureDataContext';
import { ThemeProvider } from '../contexts/ThemeContext';

void SplashScreen.preventAutoHideAsync().catch((error: unknown) => {
  if (__DEV__) {
    console.warn('Unable to keep the native splash screen visible.', error);
  }
});

const FONT_LOAD_TIMEOUT_MS = 15000;

const brandFontSources = {
  [typography.fontFamily.regular]: require('../assets/fonts/Montserrat-Regular.ttf'),
  [typography.fontFamily.medium]: require('../assets/fonts/Montserrat-Medium.ttf'),
  [typography.fontFamily.semiBold]: require('../assets/fonts/Montserrat-SemiBold.ttf'),
  [typography.fontFamily.bold]: require('../assets/fonts/Montserrat-Bold.ttf'),
};

async function loadFontSafely(
  name: string,
  load: () => Promise<void>,
): Promise<boolean> {
  let timeout: ReturnType<typeof setTimeout> | undefined;

  try {
    await Promise.race([
      load(),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error(`${name} font loading timed out.`)),
          FONT_LOAD_TIMEOUT_MS,
        );
      }),
    ]);
    return true;
  } catch (error: unknown) {
    if (__DEV__) {
      console.warn(`Unable to load ${name} font.`, error);
    }
    return false;
  } finally {
    if (timeout) {
      clearTimeout(timeout);
    }
  }
}

export default function RootLayout() {
  const [brandFontsLoaded, setBrandFontsLoaded] = useState(false);
  const [iconFontLoaded, setIconFontLoaded] = useState(false);
  const [fontLoadsSettled, setFontLoadsSettled] = useState(false);
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;

    const loadFonts = async () => {
      const brandFontsPromise = Promise.all(
        Object.entries(brandFontSources).map(([name, source]) =>
          loadFontSafely(name, () => Font.loadAsync(name, source)),
        ),
      );
      const iconFontPromise = loadFontSafely('Ionicons', () =>
        Font.loadAsync(Ionicons.font),
      );
      const [brandFontResults, iconFontResult] = await Promise.all([
        brandFontsPromise,
        iconFontPromise,
      ]);

      if (active) {
        setBrandFontsLoaded(brandFontResults.every(Boolean));
        setIconFontLoaded(iconFontResult);
        setFontLoadsSettled(true);
      }
    };

    void loadFonts().catch((error: unknown) => {
      if (__DEV__) {
        console.warn('Font initialization failed.', error);
      }
      if (active) {
        setBrandFontsLoaded(false);
        setIconFontLoaded(false);
        setFontLoadsSettled(true);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    void getOnboardingCompleted().then(setOnboardingCompleted);
  }, []);

  return (
    <FontAvailabilityContext.Provider value={brandFontsLoaded}>
      <IconFontAvailabilityContext.Provider value={iconFontLoaded}>
        <LaunchStatusContext.Provider value={{ onboardingCompleted, setOnboardingCompleted }}>
          <AuthStatusProvider>
            <HomeAuthProvider>
              <ThemeProvider>
                <FeatureDataProvider>
                  <AlertProvider>
                    <SafeAreaProvider>
                      <AppNavigator
                        fontsReady={fontLoadsSettled}
                        onboardingCompleted={onboardingCompleted}
                      />
                    </SafeAreaProvider>
                  </AlertProvider>
                </FeatureDataProvider>
              </ThemeProvider>
            </HomeAuthProvider>
          </AuthStatusProvider>
        </LaunchStatusContext.Provider>
      </IconFontAvailabilityContext.Provider>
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
  const {
    initialized,
    profileReady,
    session,
    role,
    verificationStatus,
  } = useAuthStatus();
  const appReady = fontsReady && onboardingCompleted !== null && initialized;
  const pathSegments = segments.filter((segment) => !segment.startsWith('('));
  const currentPath = pathSegments.length > 0 ? `/${pathSegments.join('/')}` : '/';
  const redirect =
    appReady && profileReady && currentPath !== '/'
      ? getGuardRedirect(currentPath, {
          hasSession: session !== null,
          onboardingCompleted: onboardingCompleted === true,
          role,
          verificationStatus,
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
      if (__DEV__) {
        console.warn('Unable to hide the native splash screen.', error);
      }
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
        <Stack.Screen name="profile" />
        <Stack.Screen name="home/consumer" />
        <Stack.Screen name="home/merchant" />
        <Stack.Screen name="home/driver" />
        <Stack.Screen name="dashboard/consumer" />
        <Stack.Screen name="dashboard/merchant" />
        <Stack.Screen name="dashboard/driver" />
        <Stack.Screen name="kyc" />
      </Stack>
    </>
  );
}
