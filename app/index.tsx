import { useEffect, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { getGuardDestination } from '../features/auth/routeGuard';
import { useAuthStatus } from '../features/auth/authStatus';
import { useLaunchStatus } from '../lib/launchStatus';

const SPLASH_DURATION_MS = 5000;

export default function IndexRoute() {
  const router = useRouter();
  const { onboardingCompleted } = useLaunchStatus();
  const { session, role, verificationStatus } = useAuthStatus();
  const [pulseAnim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const useNativeDriver = Platform.OS !== 'web';
    const pulseAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.1,
          duration: 700,
          useNativeDriver,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 700,
          useNativeDriver,
        }),
      ]),
    );

    pulseAnimation.start();
    return () => pulseAnimation.stop();
  }, [pulseAnim]);

  useEffect(() => {
    const splashTimer = setTimeout(() => {
      router.replace(
        getGuardDestination({
          hasSession: session !== null,
          onboardingCompleted: onboardingCompleted === true,
          role,
          verificationStatus,
        }),
      );
    }, SPLASH_DURATION_MS);

    return () => clearTimeout(splashTimer);
  }, [onboardingCompleted, role, router, session, verificationStatus]);

  return (
    <View style={styles.container}>
      <Animated.Image
        source={require('../assets/icon.png')}
        style={[styles.logo, { transform: [{ scale: pulseAnim }] }]}
        resizeMode="contain"
        accessibilityLabel="BrillPrime logo"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 180,
    height: 180,
  },
});
