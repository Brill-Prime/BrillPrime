import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Dimensions,
  Linking as NativeLinking,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import * as ExpoLinking from "expo-linking";
import { useAlert } from "../../../components/AlertProvider";
import EmailIcon from '../../../components/EmailIcon';
import LockIcon from '../../../components/LockIcon';
import { supabase } from "../../../lib/supabase";
import { PENDING_AUTH_ROLE_KEY, useAuthStatus } from "../../../lib/authStatus";
import { isUserRole } from "../../../lib/routeGuard";
import { validateSignInForm } from "../../../lib/authValidation";

export default function SignIn() {
  const router = useRouter();
  const { role: roleParam } = useLocalSearchParams<{ role?: string }>();
  const selectedRole = isUserRole(roleParam) ? roleParam : null;
  const { showError, showConfirmDialog } = useAlert();
  const { refreshAuthState, error: authStateError } = useAuthStatus();
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [screenData, setScreenData] = useState(Dimensions.get('window'));
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setScreenData(window);
    });

    return () => subscription?.remove();
  }, []);

  useEffect(() => {
    if (!selectedRole) {
      router.replace("/auth/role-selection");
    }
  }, [router, selectedRole]);

  useEffect(() => {
    if (authStateError) {
      setError(authStateError);
    }
  }, [authStateError]);

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSignIn = async () => {
    setError('');
    const validationError = validateSignInForm(formData.email, formData.password);
    if (validationError) {
      showError("Error", validationError);
      setError(validationError);
      return;
    }

    if (!selectedRole) {
      router.replace("/auth/role-selection");
      return;
    }

    if (!supabase) {
      const message = 'Supabase is not configured. Please try again later.';
      setError(message);
      showError("Sign In Failed", message);
      return;
    }

    setLoading(true);
    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: formData.email.trim(),
        password: formData.password,
      });

      if (signInError) {
        throw signInError;
      }

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .single();
      if (profileError) {
        throw profileError;
      }

      if (!isUserRole(profile.role)) {
        throw new Error('Your account role is not available. Please contact support.');
      }

      await AsyncStorage.removeItem(PENDING_AUTH_ROLE_KEY);
      await refreshAuthState();
      router.replace("/app-entry");
    } catch (error: unknown) {
      console.error("Error signing in:", error);

      const errorMessage =
        error instanceof Error ? error.message : "An unknown error occurred";
      const normalizedMessage = errorMessage.toLowerCase();

      if (normalizedMessage.includes("email not confirmed")) {
        router.replace("/auth/verify-email");
      } else if (
        normalizedMessage.includes("invalid login credentials") ||
        normalizedMessage.includes("invalid email or password")
      ) {
        const message = "Invalid email or password. Please check your credentials and try again.";
        showError("Sign In Failed", message);
        setError(message);
      } else if (
        normalizedMessage.includes("network") ||
        normalizedMessage.includes("connection") ||
        normalizedMessage.includes("fetch")
      ) {
        const message = "Please check your internet connection and try again.";
        showError("Network Error", message);
        setError(message);
      } else if (normalizedMessage.includes("user not found")) {
        showConfirmDialog(
          "Account Not Found",
          "No account found with this email. Would you like to sign up?",
          () => router.push({ pathname: "/auth/signup", params: { role: selectedRole } }),
        );
      } else {
        showError("Sign In Failed", errorMessage);
        setError(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSocialLogin = async (provider: 'Google' | 'Apple' | 'Facebook') => {
    if (!selectedRole) {
      router.replace("/auth/role-selection");
      return;
    }
    if (!supabase) {
      const message = 'Supabase is not configured. Please try again later.';
      setError(message);
      showError("Sign In Failed", message);
      return;
    }

    try {
      setLoading(true);
      await AsyncStorage.setItem(PENDING_AUTH_ROLE_KEY, selectedRole);
      const providerName = provider.toLowerCase() as 'google' | 'apple' | 'facebook';
      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: providerName,
        options: {
          redirectTo: ExpoLinking.createURL('auth/signin', {
            queryParams: { role: selectedRole },
          }),
          skipBrowserRedirect: true,
        },
      });
      if (oauthError) {
        throw oauthError;
      }
      if (!data.url) {
        throw new Error(`${provider} sign-in could not be started.`);
      }
      await NativeLinking.openURL(data.url);
    } catch (error) {
      console.error(`${provider} sign-in error:`, error);
      const errorMsg = error instanceof Error ? error.message : `${provider} sign-in failed. Please try again.`;
      await AsyncStorage.removeItem(PENDING_AUTH_ROLE_KEY);
      showError("Error", errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const styles = getResponsiveStyles(screenData);

  if (!selectedRole) return null;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          {/* Logo + Title */}
          <View style={styles.header}>
            <Image
              source={require('../../../assets/images/logo.png')}
              style={styles.logo}
              resizeMode="contain"
            />
            <Text style={styles.title}>Sign In</Text>
          </View>

          {/* Email */}
          <View style={styles.inputContainer}>
            <View style={styles.inputWrapper}>
              <EmailIcon size={20} color="#9CA3AF" style={styles.leftIcon} />
              <TextInput
                style={styles.input}
                value={formData.email}
                onChangeText={(value) => handleInputChange("email", value)}
                placeholder="Email or phone number"
                placeholderTextColor="#9CA3AF"
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>
          </View>

          {/* Password */}
          <View style={styles.inputContainer}>
            <View style={styles.inputWrapper}>
              <LockIcon size={20} color="#9CA3AF" style={styles.leftIcon} />
              <TextInput
                style={styles.input}
                value={formData.password}
                onChangeText={(value) => handleInputChange("password", value)}
                placeholder="Password"
                placeholderTextColor="#9CA3AF"
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                style={styles.rightIcon}
              >
                <Ionicons
                  name={showPassword ? "eye-off-outline" : "eye-outline"}
                  size={20}
                  color="#9CA3AF"
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* Error Message Display */}
          {error ? (
            <Text style={styles.errorText}>{error}</Text>
          ) : null}

          {/* Forgot Password */}
          <TouchableOpacity
            style={styles.forgotPassword}
            onPress={() =>
              router.push({ pathname: "/auth/forgot-password", params: { role: selectedRole } })
            }
          >
            <Text style={styles.forgotPasswordText}>Forgot password? Reset</Text>
          </TouchableOpacity>

          {/* Sign In Button */}
          <TouchableOpacity style={styles.signInButton} onPress={handleSignIn} disabled={loading}>
            <Text style={styles.signInText}>{loading ? 'Signing in...' : 'Sign In'}</Text>
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or continue with</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Social Buttons */}
          <View style={styles.socialContainer}>
            <TouchableOpacity
              style={styles.socialButton}
              onPress={() => handleSocialLogin("Google")}
            >
              <Ionicons name="logo-google" size={screenData.width >= 768 ? 28 : 24} color="#DB4437" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.socialButton}
              onPress={() => handleSocialLogin("Apple")}
            >
              <Ionicons name="logo-apple" size={screenData.width >= 768 ? 28 : 24} color="#000" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.socialButton}
              onPress={() => handleSocialLogin("Facebook")}
            >
              <Ionicons name="logo-facebook" size={screenData.width >= 768 ? 28 : 24} color="#1877F2" />
            </TouchableOpacity>
          </View>

          {/* Sign Up Link */}
          <View style={styles.signUpContainer}>
            <Text style={styles.signUpText}>Don&apos;t have an account? </Text>
            <TouchableOpacity onPress={() => router.push({
              pathname: "/auth/signup",
              params: { role: selectedRole },
            })}>
              <Text style={styles.signUpLink}>Sign Up</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const PRIMARY_COLOR = "rgb(11, 26, 81)";

const getResponsiveStyles = (screenData: any) => {
  const { width, height } = screenData;
  const isTablet = width >= 768;
  const isSmallScreen = width < 350;

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: "#FFFFFF",
    },
    scrollView: {
      flex: 1,
    },
    content: {
      paddingHorizontal: Math.max(20, width * 0.06),
      paddingVertical: Math.max(24, height * 0.03),
      maxWidth: isTablet ? 500 : 400,
      alignSelf: "center",
      width: "100%",
      justifyContent: "center",
      minHeight: "100%",
    },
    header: {
      alignItems: "center",
      marginBottom: Math.max(24, height * 0.04),
    },
    logo: {
      width: isTablet ? 100 : isSmallScreen ? 60 : 80,
      height: isTablet ? 80 : isSmallScreen ? 48 : 64,
      marginBottom: Math.max(6, height * 0.01),
    },
    title: {
      fontSize: isTablet ? 28 : isSmallScreen ? 20 : 24,
      fontWeight: "800",
      color: PRIMARY_COLOR,
      textAlign: "center",
    },
    inputContainer: {
      marginBottom: Math.max(14, height * 0.02),
    },
    inputWrapper: {
      flexDirection: "row",
      alignItems: "center",
      borderWidth: 1,
      borderColor: "#D1D5DB",
      borderRadius: 25,
      backgroundColor: "#FFFFFF",
      paddingHorizontal: Math.max(16, width * 0.04),
      paddingVertical: Math.max(14, height * 0.018),
      minHeight: 50,
    },
    leftIcon: {
      marginRight: 12,
    },
    input: {
      flex: 1,
      fontSize: isTablet ? 18 : isSmallScreen ? 14 : 16,
      color: "#111827",
    },
    rightIcon: {
      marginLeft: 12,
    },
    forgotPassword: {
      alignSelf: "flex-end",
      marginBottom: Math.max(16, height * 0.025),
    },
    forgotPasswordText: {
      fontSize: isTablet ? 16 : isSmallScreen ? 12 : 14,
      color: PRIMARY_COLOR,
      fontWeight: "500",
    },
    signInButton: {
      backgroundColor: PRIMARY_COLOR,
      borderRadius: 25,
      paddingVertical: Math.max(14, height * 0.02),
      alignItems: "center",
      marginBottom: Math.max(24, height * 0.04),
      minHeight: 50,
      justifyContent: "center",
    },
    signInText: {
      color: "#FFFFFF",
      fontSize: isTablet ? 18 : isSmallScreen ? 14 : 16,
      fontWeight: "500",
    },
    divider: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: Math.max(16, height * 0.025),
    },
    dividerLine: {
      flex: 1,
      height: 1,
      backgroundColor: "#000000",
    },
    dividerText: {
      paddingHorizontal: 8,
      fontSize: isTablet ? 16 : isSmallScreen ? 12 : 14,
      color: "rgb(19, 19, 19)",
      fontWeight: "300",
    },
    socialContainer: {
      flexDirection: "row",
      justifyContent: "center",
      gap: Math.max(16, width * 0.04),
      marginBottom: Math.max(16, height * 0.025),
    },
    socialButton: {
      width: isTablet ? 64 : 56,
      height: isTablet ? 64 : 56,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: "#D1D5DB",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "#FFFFFF",
    },
    signUpContainer: {
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: Math.max(10, width * 0.02),
    },
    signUpText: {
      fontSize: isTablet ? 16 : isSmallScreen ? 12 : 14,
      color: "rgb(19, 19, 19)",
      fontWeight: "300",
    },
    signUpLink: {
      fontSize: isTablet ? 16 : isSmallScreen ? 12 : 14,
      color: PRIMARY_COLOR,
      fontWeight: "700",
    },
    errorText: {
      color: 'red',
      fontSize: isTablet ? 16 : isSmallScreen ? 12 : 14,
      textAlign: 'center',
      marginBottom: Math.max(16, height * 0.025),
    },
  });
};