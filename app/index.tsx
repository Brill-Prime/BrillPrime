import { useEffect, useRef } from 'react';
import { Animated, Image, Platform, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function SplashScreen() {
  const router = useRouter();
  const fade = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const useNativeDriver = Platform.OS !== 'web';
    const pulseAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.08, duration: 1000, useNativeDriver }),
        Animated.timing(pulse, { toValue: 0.96, duration: 1000, useNativeDriver }),
      ]),
    );
    Animated.timing(fade, { toValue: 1, duration: 500, useNativeDriver }).start();
    pulseAnimation.start();
    const timer = setTimeout(() => router.replace('/onboarding'), 5000);
    return () => {
      clearTimeout(timer);
      pulseAnimation.stop();
    };
  }, [fade, pulse, router]);

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <Animated.View style={[styles.logoContainer, { opacity: fade, transform: [{ scale: pulse }] }]}>
        <Image
          source={require('../assets/images/logo.png')}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="BrillPrime logo"
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  logoContainer: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  logo: { width: 200, height: 200 },
});
