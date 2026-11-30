import { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

const NAVY = '#0b1a51';
const BLUE = '#4682b4';
const WHITE = '#ffffff';

export default function SplashScreen() {
  const router = useRouter();
  const scale = useRef(new Animated.Value(0.92)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const entrance = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 700,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        friction: 6,
        tension: 55,
        useNativeDriver: true,
      }),
    ]);

    entrance.start();
    const timer = setTimeout(() => {
      router.replace('/onboarding');
    }, 5000);

    return () => {
      clearTimeout(timer);
      entrance.stop();
    };
  }, [opacity, router, scale]);

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <View style={styles.orbTop} />
      <View style={styles.orbBottom} />
      <Animated.View style={[styles.brandGroup, { opacity, transform: [{ scale }] }]}>
        <View style={styles.brandMark}>
          <Text style={styles.brandMarkText}>B</Text>
          <View style={styles.brandMarkAccent} />
        </View>
        <Text style={styles.brandName}>BrillPrime</Text>
        <Text style={styles.tagline}>Everyday, made easier.</Text>
      </Animated.View>
      <View style={styles.footer}>
        <View style={styles.loadingTrack}>
          <View style={styles.loadingFill} />
        </View>
        <Text style={styles.footerText}>A better way to get things moving</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  orbTop: { position: 'absolute', width: 310, height: 310, borderRadius: 155, backgroundColor: '#14275f', top: -175, right: -115 },
  orbBottom: { position: 'absolute', width: 280, height: 280, borderRadius: 140, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)', bottom: -150, left: -105 },
  brandGroup: { alignItems: 'center' },
  brandMark: { width: 82, height: 82, borderRadius: 27, backgroundColor: WHITE, alignItems: 'center', justifyContent: 'center', marginBottom: 20, position: 'relative' },
  brandMarkText: { color: NAVY, fontSize: 48, fontWeight: '800', letterSpacing: -3, lineHeight: 56 },
  brandMarkAccent: { position: 'absolute', width: 12, height: 12, borderRadius: 6, backgroundColor: BLUE, right: 13, top: 13 },
  brandName: { color: WHITE, fontSize: 34, fontWeight: '800', letterSpacing: -1.2 },
  tagline: { color: '#c8d5ed', fontSize: 14, marginTop: 9, letterSpacing: 0.5 },
  footer: { position: 'absolute', bottom: 48, alignItems: 'center', width: '100%', paddingHorizontal: 40 },
  loadingTrack: { width: 92, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden', marginBottom: 15 },
  loadingFill: { width: '65%', height: '100%', borderRadius: 2, backgroundColor: '#8db9e4' },
  footerText: { color: '#aebcda', fontSize: 11, letterSpacing: 0.4 },
});
