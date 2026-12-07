import { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Dimensions,
  Animated,
  Platform,
  type ScaledSize,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";

import { BrandText } from "../../../components/BrandText";
import { colors, spacing, typography } from "../../../constants/theme";
import { useCompleteOnboarding } from "../../../lib/useCompleteOnboarding";

export default function OnboardingScreen1() {
  const router = useRouter();
  const [screenData, setScreenData] = useState(Dimensions.get("window"));
  const [fadeAnim] = useState(() => new Animated.Value(0));
  const [slideAnim] = useState(() => new Animated.Value(30));
  const { completeOnboarding, saving } = useCompleteOnboarding();

  useEffect(() => {
    const subscription = Dimensions.addEventListener("change", ({ window }: { window: ScaledSize }) => {
      setScreenData(window);
    });

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 600,
        useNativeDriver: Platform.OS !== "web",
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 50,
        friction: 7,
        useNativeDriver: Platform.OS !== "web",
      }),
    ]).start();

    return () => subscription?.remove();
  }, [fadeAnim, slideAnim]);

  const styles = getResponsiveStyles(screenData);

  return (
    <SafeAreaView style={styles.container}>
      <Animated.View
        style={[
          styles.content,
          {
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
          },
        ]}
      >
        <View style={styles.imageContainer}>
          <Image
            source={require("../../../assets/images/onboarding_img1.png")}
            style={styles.image}
            resizeMode="contain"
          />
        </View>

        <BrandText weight="bold" style={styles.title} accessibilityLabel="Welcome to Brill Prime">
          Welcome to{"\n"}Brill Prime
        </BrandText>

        <BrandText style={styles.description}>
          Your trusted financial partner for secure transactions and seamless
          money management
        </BrandText>
      </Animated.View>

      <View style={styles.footer}>
        <TouchableOpacity
          style={styles.skipButton}
          onPress={() => void completeOnboarding()}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel="Skip onboarding"
        >
          <Text style={styles.skipButtonText}>{saving ? "Please wait..." : "Skip"}</Text>
        </TouchableOpacity>

        <View style={styles.pagination}>
          <View style={[styles.dot, styles.activeDot]} />
          <View style={styles.dot} />
          <View style={styles.dot} />
        </View>

        <TouchableOpacity
          style={styles.nextButton}
          onPress={() => router.push("/onboarding/screen2")}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel="Continue onboarding"
        >
          <Text style={{ color: colors.white, fontSize: screenData.width >= 768 ? 32 : 24 }}>
            →
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const getResponsiveStyles = (screenData: ScaledSize) => {
  const { width, height } = screenData;
  const isTablet = width >= 768;
  const isSmallScreen = width < 350;

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
      paddingHorizontal: Math.max(16, width * 0.06),
      paddingVertical: Math.max(20, height * 0.04),
    },
    content: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: Math.max(8, width * 0.02),
    },
    imageContainer: {
      width: Math.min(width * 0.7, isTablet ? 320 : 280),
      height: Math.min(height * 0.4, isTablet ? 360 : 320),
      marginBottom: Math.max(20, height * 0.04),
      alignItems: "center",
      justifyContent: "center",
    },
    image: {
      width: "100%",
      height: "100%",
      borderRadius: 12,
    },
    title: {
      fontSize: isTablet
        ? typography.fontSize.title
        : isSmallScreen
          ? typography.fontSize.heading - 8
          : typography.fontSize.heading,
      color: colors.primary,
      textAlign: "center",
      marginBottom: Math.max(spacing.md, height * 0.02),
      lineHeight: isTablet ? 40 : isSmallScreen ? 28 : 32,
      maxWidth: width * 0.9,
    },
    description: {
      fontSize: isTablet
        ? typography.fontSize.body
        : isSmallScreen
          ? typography.fontSize.caption - 1
          : typography.fontSize.caption,
      color: colors.mutedText,
      textAlign: "center",
      lineHeight: isTablet ? typography.lineHeight.body : typography.lineHeight.body - 4,
      marginBottom: Math.max(spacing.xxl, height * 0.06),
      maxWidth: Math.min(width * 0.85, 320),
    },
    pagination: {
      flexDirection: "row",
      gap: 8,
    },
    dot: {
      width: isTablet ? 10 : 8,
      height: isTablet ? 10 : 8,
      borderRadius: isTablet ? 5 : 4,
      backgroundColor: "rgb(224, 224, 224)",
    },
    activeDot: {
      backgroundColor: colors.primary,
    },
    footer: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: Math.max(8, width * 0.02),
      paddingBottom: Math.max(16, height * 0.02),
    },
    skipButton: {
      minHeight: 44,
      justifyContent: "center",
      paddingHorizontal: 8,
    },
    skipButtonText: {
      color: colors.primary,
      fontSize: typography.fontSize.caption,
      fontWeight: "600",
    },
    nextButton: {
      width: isTablet ? 64 : 56,
      height: isTablet ? 64 : 56,
      borderRadius: 999,
      backgroundColor: colors.secondary,
      alignItems: "center",
      justifyContent: "center",
      elevation: 4,
    },
  });
};