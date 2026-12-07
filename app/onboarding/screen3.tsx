import React, { useState, useEffect } from "react";
import {
  Alert,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Dimensions,
  type ScaledSize,
} from "react-native";
import { useRouter } from "expo-router";

import { useLaunchStatus } from "../../lib/launchStatus";
import { saveOnboardingCompleted } from "../../lib/onboardingStorage";

export default function OnboardingScreen3() {
  const router = useRouter();
  const { setOnboardingCompleted } = useLaunchStatus();
  const [screenData, setScreenData] = useState(Dimensions.get("window"));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const subscription = Dimensions.addEventListener("change", ({ window }: { window: ScaledSize }) => {
      setScreenData(window);
    });

    return () => subscription?.remove();
  }, []);

  const handleGetStarted = async () => {
    if (saving) {
      return;
    }

    setSaving(true);
    try {
      const saved = await saveOnboardingCompleted();
      if (!saved) {
        Alert.alert(
          "Could not save your progress",
          "Please try again. Onboarding will be shown the next time you open the app.",
        );
        return;
      }

      setOnboardingCompleted(true);
      router.dismissAll();
      router.replace("/app-entry");
    } catch (error) {
      console.error("Unable to complete onboarding.", error);
      Alert.alert("Could not save your progress", "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const styles = getResponsiveStyles(screenData);

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <View style={styles.imageContainer}>
          <Image
            source={require("../../assets/images/onboarding_img3.png")}
            style={styles.image}
            resizeMode="contain"
          />
        </View>

        <Text style={styles.title} accessibilityLabel="Bank-Level Security">
          Bank-Level{"\n"}Security
        </Text>

        <Text style={styles.description}>
          Your data is protected with end-to-end encryption, biometric
          authentication, and advanced fraud detection
        </Text>
      </View>

      <View style={styles.footer}>
        <View style={styles.pagination}>
          <View style={styles.dot} />
          <View style={styles.dot} />
          <View style={[styles.dot, styles.activeDot]} />
        </View>

        <TouchableOpacity
          style={[styles.getStartedButton, saving && styles.disabledButton]}
          onPress={() => void handleGetStarted()}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel="Get started"
        >
          <Text style={styles.getStartedButtonText}>
            {saving ? "Please wait..." : "Get Started"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const getResponsiveStyles = (screenData: ScaledSize) => {
  const { width, height } = screenData;
  const isTablet = width >= 768;
  const isSmallScreen = width < 350;

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: "white",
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
      fontSize: isTablet ? 32 : isSmallScreen ? 20 : 24,
      fontWeight: "800",
      color: "rgb(11, 26, 81)",
      textAlign: "center",
      marginBottom: Math.max(12, height * 0.02),
      lineHeight: isTablet ? 40 : isSmallScreen ? 28 : 32,
      maxWidth: width * 0.9,
    },
    description: {
      fontSize: isTablet ? 16 : isSmallScreen ? 13 : 14,
      color: "rgb(136, 136, 136)",
      textAlign: "center",
      lineHeight: isTablet ? 24 : 20,
      marginBottom: Math.max(40, height * 0.06),
      maxWidth: Math.min(width * 0.85, 320),
      fontWeight: "300",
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
      backgroundColor: "rgb(11, 26, 81)",
    },
    footer: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: Math.max(8, width * 0.02),
      paddingBottom: Math.max(16, height * 0.02),
    },
    getStartedButton: {
      backgroundColor: "rgb(70, 130, 180)",
      borderRadius: 30,
      paddingHorizontal: Math.max(24, width * 0.08),
      paddingVertical: Math.max(12, height * 0.015),
      minWidth: Math.min(width * 0.4, 160),
      shadowColor: "#000",
      shadowOffset: {
        width: 0,
        height: 2,
      },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 4,
    },
    disabledButton: {
      opacity: 0.65,
    },
    getStartedButtonText: {
      color: "white",
      fontSize: isTablet ? 18 : isSmallScreen ? 14 : 16,
      fontWeight: "500",
      textAlign: "center",
    },
  });
};