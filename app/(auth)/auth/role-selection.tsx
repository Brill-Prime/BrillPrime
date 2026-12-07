import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Dimensions,
  Platform,
  ViewStyle,
  TextStyle,
  ImageStyle,
  ScaledSize,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { authService, isAuthConfigured } from "../../../features/auth/authService";
import { PENDING_AUTH_ROLE_KEY, useAuthStatus } from "../../../features/auth/authStatus";
import type { UserRole } from "../../../features/auth/routeGuard";
import { logAuthError, mapAuthError } from "../../../features/auth/authErrors";


interface Styles {
  container: ViewStyle;
  logoContainer: ViewStyle;
  logo: ImageStyle;
  buttonsContainer: ViewStyle;
  roleButton: ViewStyle;
  roleButtonText: TextStyle;
  infoTextContainer: ViewStyle;
  infoText: TextStyle;
}

export default function RoleSelection() {
  const router = useRouter();
  const { session, role: assignedRole, refreshProfile } = useAuthStatus();
  const [screenData, setScreenData] = useState<ScaledSize>(Dimensions.get('window'));
  const [completingSignup, setCompletingSignup] = useState(false);

  useEffect(() => {
    const subscription = Dimensions.addEventListener(
      'change',
      ({ window }: { window: ScaledSize }) => {
      setScreenData(window);
      },
    );

    return () => subscription?.remove();
  }, []);

  const proceedToAuth = async (role: UserRole) => {
    if (session && !assignedRole) {
      if (!isAuthConfigured()) {
        Alert.alert('Unable to continue', 'Supabase is not configured. Please try again later.');
        return;
      }

      setCompletingSignup(true);
      try {
        await AsyncStorage.setItem(PENDING_AUTH_ROLE_KEY, role);
        const { error } = await authService.completeSignup(role);
        if (error) {
          throw error;
        }

        try {
          await AsyncStorage.removeItem(PENDING_AUTH_ROLE_KEY);
        } catch (storageError) {
          logAuthError('Unable to clear the pending signup role', storageError);
        }
        await refreshProfile();
        router.replace('/app-entry');
      } catch (error) {
        logAuthError('Unable to complete signup', error);
        try {
          await AsyncStorage.removeItem(PENDING_AUTH_ROLE_KEY);
        } catch (storageError) {
          logAuthError('Unable to clear the pending signup role', storageError);
        }
        const failure = mapAuthError(error);
        Alert.alert(
          failure.title,
          failure.message,
        );
      } finally {
        setCompletingSignup(false);
      }
      return;
    }

    router.replace({ pathname: "/auth/signup", params: { role } });
  };

  const styles = getResponsiveStyles(screenData);

  return (
    <View style={styles.container}>
      {/* Logo */}
      <View style={styles.logoContainer}>
        <Image
          source={require('../../../assets/images/role_selection_logo.png')}
          style={styles.logo}
          resizeMode="contain"
        />
      </View>

      {/* Role Buttons */}
      <View style={styles.buttonsContainer}>
        <TouchableOpacity
          style={styles.roleButton}
          onPress={() => void proceedToAuth("consumer")}
          disabled={completingSignup}
          activeOpacity={0.9}
          accessibilityRole="button"
          accessibilityLabel="Consumer"
        >
          <Text style={styles.roleButtonText}>Consumer</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.roleButton}
          onPress={() => void proceedToAuth("merchant")}
          disabled={completingSignup}
          activeOpacity={0.9}
          accessibilityRole="button"
          accessibilityLabel="Merchant"
        >
          <Text style={styles.roleButtonText}>Merchant</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.roleButton}
          onPress={() => void proceedToAuth("driver")}
          disabled={completingSignup}
          activeOpacity={0.9}
          accessibilityRole="button"
          accessibilityLabel="Driver"
        >
          <Text style={styles.roleButtonText}>Driver</Text>
        </TouchableOpacity>

        {/* Info text */}
        <View style={styles.infoTextContainer}>
          <Text style={styles.infoText}>Make a selection to get started</Text>
        </View>
      </View>
    </View>
  );
}

const PRIMARY_COLOR = "rgb(11, 26, 81)";

const getResponsiveStyles = (screenData: ScaledSize): Styles => {
  const { width, height } = screenData;
  const isTablet = width >= 768;
  const isSmallScreen = width < 350;
  const isWeb = Platform.OS === 'web';

  // Web-specific styles
  const webContainer: ViewStyle = isWeb ? {
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  } : {};

  const webButtons: ViewStyle = isWeb ? {
    boxSizing: 'border-box' as const,
  } : {};

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: "#fff",
      justifyContent: "space-between",
      margin: 0,
      padding: 0,
      borderWidth: 0,
      ...webContainer,
    },
    logoContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: Math.max(20, width * 0.05),
    },
    logo: {
      width: isTablet ? 160 : Math.min(width * 0.35, 140),
      height: isTablet ? 160 : Math.min(width * 0.35, 140),
    },
    buttonsContainer: {
      paddingHorizontal: Math.max(20, width * 0.08),
      paddingBottom: Math.max(30, height * 0.05),
      maxWidth: Math.min(width, 400),
      alignSelf: "center",
      width: "100%",
      ...webButtons,
    },
    roleButton: {
      backgroundColor: PRIMARY_COLOR,
      paddingVertical: Math.max(14, height * 0.02),
      borderRadius: 25,
      alignItems: "center",
      marginBottom: Math.max(12, height * 0.018),
      minHeight: 50,
      justifyContent: "center",
    },
    roleButtonText: {
      color: "white",
      fontSize: isTablet ? 20 : isSmallScreen ? 14 : 16,
      fontWeight: "600",
    },
    infoTextContainer: {
      marginTop: 20,
    },
    infoText: {
      color: "rgb(19, 19, 19)",
      fontSize: isTablet ? 16 : isSmallScreen ? 12 : 14,
      textAlign: "center",
      fontWeight: "300",
    },
  });
};