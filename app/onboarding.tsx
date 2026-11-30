import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

const NAVY = '#0b1a51';
const BLUE = '#4682b4';
const GREY = '#888888';

const SLIDES = [
  {
    title: 'Welcome to\nBrill Prime',
    description: 'Your trusted financial partner for secure transactions and seamless money management',
    image: require('../assets/images/onboarding_img1.png'),
  },
  {
    title: 'Smart Financial\nManagement',
    description: 'Track your expenses, manage multiple accounts, and make informed financial decisions with our advanced analytics',
    image: require('../assets/images/onboarding_img2.png'),
  },
  {
    title: 'Bank-Level\nSecurity',
    description: 'Your data is protected with end-to-end encryption, biometric authentication, and advanced fraud detection',
    image: require('../assets/images/onboarding_img3.png'),
  },
];

export default function OnboardingScreen() {
  const [activeIndex, setActiveIndex] = useState(0);
  const fade = useRef(new Animated.Value(1)).current;
  const slideUp = useRef(new Animated.Value(0)).current;
  const { width, height } = useWindowDimensions();
  const isTablet = width >= 768;
  const isSmallScreen = width < 350;
  const isLast = activeIndex === SLIDES.length - 1;
  const current = SLIDES[activeIndex] ?? SLIDES[0];

  useEffect(() => {
    fade.setValue(0);
    slideUp.setValue(24);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.spring(slideUp, { toValue: 0, tension: 50, friction: 7, useNativeDriver: true }),
    ]).start();
  }, [activeIndex, fade, slideUp]);

  const advance = () => {
    if (isLast) {
      Alert.alert(
        'Welcome to BrillPrime',
        'The onboarding screens are complete. Account setup will be added in the next development stage.',
      );
      return;
    }
    setActiveIndex((value) => Math.min(value + 1, SLIDES.length - 1));
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <View style={[styles.container, { paddingHorizontal: Math.max(16, width * 0.06), paddingVertical: Math.max(16, height * 0.025) }]}>
        <Animated.View style={[styles.content, { opacity: fade, transform: [{ translateY: slideUp }] }]}>
          <View style={{
            width: Math.min(width * 0.7, isTablet ? 320 : 280),
            height: Math.min(height * 0.4, isTablet ? 360 : 320),
            minHeight: 190,
            marginBottom: Math.max(20, height * 0.04),
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            <Image source={current.image} style={styles.image} resizeMode="contain" />
          </View>
          <Text style={[
            styles.title,
            { fontSize: isTablet ? 32 : isSmallScreen ? 20 : 24, lineHeight: isTablet ? 40 : isSmallScreen ? 28 : 32 },
          ]}>{current.title}</Text>
          <Text style={[
            styles.description,
            { fontSize: isTablet ? 16 : isSmallScreen ? 13 : 14, lineHeight: isTablet ? 24 : 20 },
          ]}>{current.description}</Text>
        </Animated.View>

        <View style={styles.footer}>
          <View style={styles.pagination}>
            {SLIDES.map((item, index) => (
              <View key={item.title} style={[styles.dot, index === activeIndex && styles.activeDot]} />
            ))}
          </View>
          <Pressable
            onPress={advance}
            accessibilityRole="button"
            accessibilityLabel={isLast ? 'Finish onboarding' : 'Continue onboarding'}
            style={({ pressed }) => [isLast ? styles.nextTextButton : styles.nextButton, pressed && styles.pressed]}
          >
            {isLast ? <Text style={styles.nextText}>Next</Text> : <Text style={styles.arrow}>→</Text>}
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#FFFFFF' },
  container: { flex: 1 },
  content: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8 },
  image: { width: '100%', height: '100%', borderRadius: 12 },
  title: {
    fontFamily: 'Montserrat-ExtraBold',
    color: NAVY,
    textAlign: 'center',
    marginBottom: 12,
    maxWidth: '95%',
  },
  description: {
    fontFamily: 'Montserrat-Regular',
    color: GREY,
    textAlign: 'center',
    marginBottom: 32,
    maxWidth: 320,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 12,
  },
  pagination: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#E0E0E0' },
  activeDot: { backgroundColor: NAVY },
  nextButton: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: BLUE,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1, shadowRadius: 8, elevation: 4,
  },
  arrow: { color: '#FFFFFF', fontSize: 28, fontWeight: '700', marginTop: -3 },
  nextTextButton: {
    minWidth: 120, borderRadius: 30, backgroundColor: BLUE,
    paddingHorizontal: 24, paddingVertical: 13, alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1, shadowRadius: 8, elevation: 4,
  },
  nextText: { color: '#FFFFFF', fontFamily: 'Montserrat-Medium', fontSize: 16 },
  pressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },
});
