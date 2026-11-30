import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';

const NAVY = '#0b1a51';
const ACTIVE_NAVY = '#010e42';
const BLUE = '#4682b4';
const MUTED = '#66718a';
const PALE_BLUE = '#edf4fb';

type Slide = {
  eyebrow: string;
  title: string;
  highlight: string;
  description: string;
  visual: 'market' | 'delivery' | 'connected';
};

const SLIDES: Slide[] = [
  {
    eyebrow: 'WELCOME TO BRILLPRIME',
    title: 'Your everyday needs,',
    highlight: 'all in one place.',
    description: 'Discover products and essentials from merchants around you, all through one simple experience.',
    visual: 'market',
  },
  {
    eyebrow: 'SHOP LOCAL. MOVE EASY.',
    title: 'From local stores',
    highlight: 'to your doorstep.',
    description: 'Choose delivery or pickup and stay informed as your order moves from the merchant to you.',
    visual: 'delivery',
  },
  {
    eyebrow: 'MORE THAN A MARKETPLACE',
    title: 'A simpler way to',
    highlight: 'get things moving.',
    description: 'BrillPrime brings shopping, everyday essentials and convenient services together as we grow.',
    visual: 'connected',
  },
];

function MarketIllustration() {
  return (
    <View style={artStyles.stage}>
      <View style={[artStyles.backdropCircle, { backgroundColor: '#dceafa' }]} />
      <View style={[artStyles.floatingCard, artStyles.topCard]}>
        <View style={artStyles.miniIcon}><Text style={artStyles.emoji}>⌕</Text></View>
        <View style={artStyles.fakeLines}>
          <View style={[artStyles.line, { width: 76 }]} />
          <View style={[artStyles.line, artStyles.shortLine]} />
        </View>
        <View style={artStyles.dot} />
      </View>
      <View style={artStyles.marketCard}>
        <View style={artStyles.marketHeader}>
          <View style={artStyles.storeMark}><Text style={artStyles.storeMarkText}>B</Text></View>
          <View style={artStyles.fakeLines}>
            <View style={[artStyles.line, { width: 95 }]} />
            <View style={[artStyles.line, artStyles.shortLine]} />
          </View>
        </View>
        <View style={artStyles.productRow}>
          <View style={[artStyles.productTile, { backgroundColor: '#e9f2e8' }]}><Text style={artStyles.productEmoji}>🥑</Text></View>
          <View style={[artStyles.productTile, { backgroundColor: '#fff0df' }]}><Text style={artStyles.productEmoji}>🍊</Text></View>
          <View style={[artStyles.productTile, { backgroundColor: '#e8e9fb' }]}><Text style={artStyles.productEmoji}>🧴</Text></View>
        </View>
        <View style={artStyles.marketFooter}>
          <View style={[artStyles.line, { width: 84 }]} />
          <View style={artStyles.pricePill}><Text style={artStyles.pricePillText}>Explore</Text></View>
        </View>
      </View>
      <View style={[artStyles.floatingCard, artStyles.bottomCard]}>
        <Text style={artStyles.pinEmoji}>⌖</Text>
        <Text style={artStyles.floatingLabel}>Near you</Text>
      </View>
    </View>
  );
}

function DeliveryIllustration() {
  return (
    <View style={artStyles.stage}>
      <View style={[artStyles.backdropCircle, { backgroundColor: '#e2edf8' }]} />
      <View style={artStyles.routeLine} />
      <View style={[artStyles.routeDot, { top: 58, left: 55 }]} />
      <View style={[artStyles.routeDot, { bottom: 64, right: 48, backgroundColor: '#8db9e4' }]} />
      <View style={artStyles.deliveryCard}>
        <View style={artStyles.deliveryTop}>
          <View style={artStyles.deliveryIcon}><Text style={artStyles.deliveryEmoji}>🚚</Text></View>
          <View style={artStyles.fakeLines}>
            <View style={[artStyles.line, { width: 118 }]} />
            <View style={[artStyles.line, artStyles.shortLine, { width: 75 }]} />
          </View>
        </View>
        <View style={artStyles.mapPanel}>
          <View style={artStyles.mapRoadHorizontal} />
          <View style={artStyles.mapRoadVertical} />
          <View style={artStyles.mapRoute} />
          <View style={artStyles.mapPin}><Text style={artStyles.mapPinText}>•</Text></View>
        </View>
        <View style={artStyles.deliveryStatus}>
          <View style={artStyles.statusCheck}><Text style={artStyles.checkText}>✓</Text></View>
          <Text style={artStyles.statusText}>Order on its way</Text>
          <View style={artStyles.statusPulse} />
        </View>
      </View>
    </View>
  );
}

function ConnectedIllustration() {
  return (
    <View style={artStyles.stage}>
      <View style={[artStyles.backdropCircle, { backgroundColor: '#e5edf9' }]} />
      <View style={artStyles.centerHub}>
        <View style={artStyles.hubMark}><Text style={artStyles.hubMarkText}>B</Text></View>
        <Text style={artStyles.hubLabel}>BrillPrime</Text>
      </View>
      <View style={[artStyles.orbitCard, artStyles.orbitTopLeft]}>
        <Text style={artStyles.orbitEmoji}>🛍️</Text><Text style={artStyles.orbitLabel}>Shop</Text>
      </View>
      <View style={[artStyles.orbitCard, artStyles.orbitTopRight]}>
        <Text style={artStyles.orbitEmoji}>📦</Text><Text style={artStyles.orbitLabel}>Deliver</Text>
      </View>
      <View style={[artStyles.orbitCard, artStyles.orbitBottomLeft]}>
        <Text style={artStyles.orbitEmoji}>⛽</Text><Text style={artStyles.orbitLabel}>Essentials</Text>
      </View>
      <View style={[artStyles.orbitCard, artStyles.orbitBottomRight]}>
        <Text style={artStyles.orbitEmoji}>＋</Text><Text style={artStyles.orbitLabel}>More</Text>
      </View>
    </View>
  );
}

function Illustration({ type }: { type: Slide['visual'] }) {
  if (type === 'market') return <MarketIllustration />;
  if (type === 'delivery') return <DeliveryIllustration />;
  return <ConnectedIllustration />;
}

export default function OnboardingScreen() {
  const [activeIndex, setActiveIndex] = useState(0);
  const fade = useRef(new Animated.Value(1)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const { height } = useWindowDimensions();
  const slide = SLIDES[activeIndex];
  const isLast = activeIndex === SLIDES.length - 1;

  useEffect(() => {
    fade.setValue(0);
    translateY.setValue(12);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 280, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 280, useNativeDriver: true }),
    ]).start();
  }, [activeIndex, fade, translateY]);

  const advance = () => {
    if (isLast) {
      Alert.alert(
        'You’re all set',
        'Thanks for choosing BrillPrime. Account setup and shopping will be introduced in the next development stage.',
      );
      return;
    }
    setActiveIndex((current) => Math.min(current + 1, SLIDES.length - 1));
  };

  const skip = () => setActiveIndex(SLIDES.length - 1);

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.wordmark}>
            <View style={styles.wordmarkMark}><Text style={styles.wordmarkMarkText}>B</Text></View>
            <Text style={styles.wordmarkText}>BrillPrime</Text>
          </View>
          {!isLast ? (
            <Pressable accessibilityRole="button" onPress={skip} hitSlop={12}>
              <Text style={styles.skipText}>Skip</Text>
            </Pressable>
          ) : (
            <View style={styles.stepLabel}><Text style={styles.stepLabelText}>LET’S BEGIN</Text></View>
          )}
        </View>

        <Animated.View
          style={[
            styles.content,
            { opacity: fade, transform: [{ translateY }] },
            height < 760 ? styles.compactContent : null,
          ]}
        >
          <View style={styles.illustrationWrap}>
            <Illustration type={slide.visual} />
          </View>
          <View style={styles.copy}>
            <Text style={styles.eyebrow}>{slide.eyebrow}</Text>
            <Text style={styles.title}>{slide.title}</Text>
            <Text style={styles.highlight}>{slide.highlight}</Text>
            <Text style={styles.description}>{slide.description}</Text>
          </View>
        </Animated.View>

        <View style={styles.bottomArea}>
          <View style={styles.progressRow}>
            <View style={styles.pagination}>
              {SLIDES.map((item, index) => (
                <View
                  key={item.eyebrow}
                  style={[styles.pageDot, index === activeIndex ? styles.activePageDot : null]}
                />
              ))}
            </View>
            <Text style={styles.pageCount}>0{activeIndex + 1} <Text style={styles.pageCountMuted}>/ 0{SLIDES.length}</Text></Text>
          </View>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              onPress={advance}
              style={({ pressed }) => [styles.primaryButton, pressed ? styles.buttonPressed : null]}
            >
              <Text style={styles.primaryButtonText}>{isLast ? 'Get Started' : 'Continue'}</Text>
              <Text style={styles.buttonArrow}>→</Text>
            </Pressable>
            {activeIndex > 0 && !isLast ? (
              <Pressable accessibilityRole="button" onPress={() => setActiveIndex((current) => current - 1)} style={styles.backButton}>
                <Text style={styles.backButtonText}>Back</Text>
              </Pressable>
            ) : null}
          </View>
          <Text style={styles.footerNote}>SHOP • CONNECT • GET IT DELIVERED</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#ffffff' },
  container: { flex: 1, paddingHorizontal: 25, paddingTop: 8, paddingBottom: 12 },
  header: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  wordmarkMark: { width: 30, height: 30, borderRadius: 10, backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center' },
  wordmarkMarkText: { color: '#ffffff', fontSize: 19, fontWeight: '800', lineHeight: 23 },
  wordmarkText: { color: NAVY, fontSize: 17, fontWeight: '800', letterSpacing: -0.5 },
  skipText: { color: MUTED, fontSize: 14, fontWeight: '600', padding: 8 },
  stepLabel: { backgroundColor: PALE_BLUE, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 20 },
  stepLabelText: { color: BLUE, fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  content: { flex: 1, justifyContent: 'center', paddingBottom: 8 },
  compactContent: { justifyContent: 'space-evenly' },
  illustrationWrap: { height: '52%', minHeight: 245, maxHeight: 390, justifyContent: 'center', alignItems: 'center' },
  copy: { paddingTop: 8, alignItems: 'flex-start' },
  eyebrow: { color: BLUE, fontSize: 10, fontWeight: '800', letterSpacing: 1.5, marginBottom: 13 },
  title: { color: ACTIVE_NAVY, fontSize: 29, lineHeight: 35, fontWeight: '800', letterSpacing: -0.8 },
  highlight: { color: BLUE, fontSize: 29, lineHeight: 36, fontWeight: '800', letterSpacing: -0.8 },
  description: { color: MUTED, fontSize: 14, lineHeight: 23, marginTop: 13, maxWidth: 330 },
  bottomArea: { paddingTop: 10 },
  progressRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 17 },
  pagination: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pageDot: { width: 7, height: 7, borderRadius: 5, backgroundColor: '#dce3ed' },
  activePageDot: { width: 24, backgroundColor: BLUE },
  pageCount: { color: NAVY, fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  pageCountMuted: { color: '#a5adbb', fontWeight: '600' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  primaryButton: { flex: 1, height: 56, borderRadius: 16, backgroundColor: NAVY, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 13, shadowColor: NAVY, shadowOffset: { width: 0, height: 7 }, shadowOpacity: 0.16, shadowRadius: 12, elevation: 4 },
  buttonPressed: { opacity: 0.86, transform: [{ scale: 0.99 }] },
  primaryButtonText: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
  buttonArrow: { color: '#ffffff', fontSize: 21, marginTop: -2 },
  backButton: { paddingHorizontal: 8, paddingVertical: 15 },
  backButtonText: { color: MUTED, fontSize: 13, fontWeight: '600' },
  footerNote: { textAlign: 'center', color: '#a4adbd', fontSize: 8, letterSpacing: 1.5, fontWeight: '700', marginTop: 17 },
});

const artStyles = StyleSheet.create({
  stage: { width: '100%', height: '100%', maxWidth: 360, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  backdropCircle: { position: 'absolute', width: 250, height: 250, borderRadius: 125, top: '50%', left: '50%', marginLeft: -125, marginTop: -125 },
  floatingCard: { position: 'absolute', backgroundColor: '#ffffff', borderRadius: 14, flexDirection: 'row', alignItems: 'center', padding: 11, shadowColor: '#13285b', shadowOpacity: 0.12, shadowRadius: 15, shadowOffset: { width: 0, height: 7 }, elevation: 5 },
  topCard: { top: '12%', right: '3%', width: 178 },
  bottomCard: { bottom: '12%', left: '2%', paddingHorizontal: 14 },
  miniIcon: { width: 31, height: 31, borderRadius: 10, backgroundColor: PALE_BLUE, alignItems: 'center', justifyContent: 'center', marginRight: 9 },
  emoji: { color: NAVY, fontSize: 24, lineHeight: 27 },
  fakeLines: { gap: 6 },
  line: { height: 6, borderRadius: 4, backgroundColor: '#d7e0ec' },
  shortLine: { width: 49, height: 5, backgroundColor: '#edf0f5' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#6ab58c', marginLeft: 'auto' },
  marketCard: { width: '78%', backgroundColor: '#ffffff', borderRadius: 23, padding: 16, shadowColor: NAVY, shadowOpacity: 0.13, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 7 },
  marketHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  storeMark: { width: 36, height: 36, borderRadius: 12, backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center' },
  storeMarkText: { color: '#ffffff', fontSize: 21, fontWeight: '800' },
  productRow: { flexDirection: 'row', gap: 8 },
  productTile: { flex: 1, height: 82, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  productEmoji: { fontSize: 29 },
  marketFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 15 },
  pricePill: { backgroundColor: PALE_BLUE, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 10 },
  pricePillText: { color: NAVY, fontSize: 9, fontWeight: '800' },
  pinEmoji: { color: BLUE, fontSize: 25, marginRight: 7 },
  floatingLabel: { color: NAVY, fontSize: 11, fontWeight: '700' },
  routeLine: { position: 'absolute', width: 205, height: 130, borderWidth: 3, borderColor: '#9bbbdc', borderStyle: 'dashed', borderRadius: 90, transform: [{ rotate: '-28deg' }] },
  routeDot: { position: 'absolute', width: 17, height: 17, borderRadius: 9, backgroundColor: BLUE, borderWidth: 4, borderColor: '#ffffff' },
  deliveryCard: { width: '79%', backgroundColor: '#ffffff', borderRadius: 23, padding: 16, shadowColor: NAVY, shadowOpacity: 0.13, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 7 },
  deliveryTop: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 14 },
  deliveryIcon: { width: 43, height: 43, borderRadius: 14, backgroundColor: PALE_BLUE, alignItems: 'center', justifyContent: 'center' },
  deliveryEmoji: { fontSize: 24 },
  mapPanel: { height: 125, borderRadius: 15, backgroundColor: '#edf3f8', overflow: 'hidden', position: 'relative' },
  mapRoadHorizontal: { position: 'absolute', width: '130%', height: 18, backgroundColor: '#ffffff', top: 54, left: -15, transform: [{ rotate: '-15deg' }] },
  mapRoadVertical: { position: 'absolute', width: 17, height: '140%', backgroundColor: '#ffffff', top: -15, left: '48%', transform: [{ rotate: '25deg' }] },
  mapRoute: { position: 'absolute', width: 110, height: 60, borderTopWidth: 3, borderRightWidth: 3, borderColor: BLUE, borderTopRightRadius: 35, top: 32, left: 63, transform: [{ rotate: '12deg' }] },
  mapPin: { position: 'absolute', right: 31, top: 27, width: 23, height: 23, borderRadius: 12, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center' },
  mapPinText: { color: '#ffffff', fontSize: 16, lineHeight: 18 },
  deliveryStatus: { flexDirection: 'row', alignItems: 'center', marginTop: 15, gap: 9 },
  statusCheck: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#e5f4eb', alignItems: 'center', justifyContent: 'center' },
  checkText: { color: '#39845a', fontSize: 13, fontWeight: '800' },
  statusText: { color: NAVY, fontSize: 11, fontWeight: '700' },
  statusPulse: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#54b47d', marginLeft: 'auto' },
  centerHub: { width: 116, height: 116, borderRadius: 58, backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center', zIndex: 2, shadowColor: NAVY, shadowOpacity: 0.2, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  hubMark: { width: 37, height: 37, borderRadius: 12, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  hubMarkText: { color: NAVY, fontSize: 24, fontWeight: '800' },
  hubLabel: { color: '#ffffff', fontSize: 10, fontWeight: '700', marginTop: 6 },
  orbitCard: { position: 'absolute', width: 94, height: 78, borderRadius: 17, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', gap: 4, shadowColor: NAVY, shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 4, zIndex: 3 },
  orbitTopLeft: { top: '9%', left: '4%' },
  orbitTopRight: { top: '9%', right: '4%' },
  orbitBottomLeft: { bottom: '9%', left: '4%' },
  orbitBottomRight: { bottom: '9%', right: '4%' },
  orbitEmoji: { fontSize: 23 },
  orbitLabel: { color: NAVY, fontSize: 9, fontWeight: '700' },
});
