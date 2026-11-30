import { useEffect, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function SplashScreen() {
  const router = useRouter();
  const [fade] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.94));

  useEffect(() => {
    const native = Platform.OS !== 'web';
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 650, useNativeDriver: native }),
      Animated.spring(scale, { toValue: 1, tension: 45, friction: 6, useNativeDriver: native }),
    ]).start();
    const timer = setTimeout(() => router.replace('/onboarding'), 2200);
    return () => clearTimeout(timer);
  }, [fade, scale, router]);

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <Animated.View style={[styles.mark, { opacity: fade, transform: [{ scale }] }]}>
        <View style={styles.ball}><Text style={styles.ballText}>TT</Text></View>
        <Text style={styles.name}>TOUCHLINE<Text style={styles.accent}> TROLLS</Text></Text>
        <Text style={styles.tagline}>Football banter. No mercy for the badge.</Text>
      </Animated.View>
    </View>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#101828', alignItems: 'center', justifyContent: 'center' },
  mark: { alignItems: 'center', padding: 24 },
  ball: { width: 88, height: 88, borderRadius: 44, backgroundColor: '#F4C430', alignItems: 'center', justifyContent: 'center', marginBottom: 22 },
  ballText: { color: '#101828', fontSize: 26, fontWeight: '900', letterSpacing: -1 },
  name: { color: '#FFFFFF', fontSize: 25, fontWeight: '900', letterSpacing: 1.3 },
  accent: { color: '#F4C430' },
  tagline: { color: '#AAB4C5', marginTop: 12, fontSize: 13, textAlign: 'center' },
});