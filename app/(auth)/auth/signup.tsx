import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, Image, ScrollView } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as ExpoLinking from "expo-linking";
import Ionicons from "../../../components/SafeIonicons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAlert } from "../../../components/AlertProvider";
import AlertModal from "../../../components/AlertModal";
import EmailIcon from '../../../components/EmailIcon';
import LockIcon from '../../../components/LockIcon';
import { authService, isAuthConfigured } from "../../../features/auth/authService";
import { startSocialAuth } from "../../../features/auth/socialAuth";
import { PENDING_AUTH_ROLE_KEY, useAuthStatus } from "../../../features/auth/authStatus";
import { isUserRole } from "../../../features/auth/routeGuard";
import {
  MAX_AUTH_EMAIL_LENGTH,
  MAX_AUTH_NAME_LENGTH,
  MAX_AUTH_PASSWORD_LENGTH,
  MAX_AUTH_PHONE_LENGTH,
  normalizeEmail,
  validateSignUpForm,
} from "../../../features/auth/authValidation";
import { logAuthError, mapAuthError } from "../../../features/auth/authErrors";
import { socialProviderImages } from "../../../lib/socialProviderImages";
import AuthBackButton from "./AuthBackButton";

export default function SignUp() {
  const router = useRouter();
  const { role: roleParam } = useLocalSearchParams<{ role?: string }>();
  const { showError, showConfirmDialog, showSuccess } = useAlert();
  const { refreshAuthState } = useAuthStatus();
  const selectedRole = isUserRole(roleParam) ? roleParam : null;
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: ""
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showOtpModal, setShowOtpModal] = useState(false);

  useEffect(() => {
    if (!selectedRole) {
      router.replace("/auth/role-selection");
    }
  }, [router, selectedRole]);

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleSignUp = async () => {
    const validationError = validateSignUpForm(formData);
    if (validationError) {
      showError("Error", validationError);
      return;
    }

    if (!selectedRole) {
      router.replace("/auth/role-selection");
      return;
    }

    if (!isAuthConfigured()) {
      showError("Sign Up Failed", "Supabase is not configured. Please try again later.");
      return;
    }

    setLoading(true);

    try {
      await AsyncStorage.setItem(PENDING_AUTH_ROLE_KEY, selectedRole);
      const { data, error: signUpError } = await authService.signUpWithEmail(
        normalizeEmail(formData.email),
        formData.password,
        {
          emailRedirectTo: ExpoLinking.createURL("auth/verify-email"),
          data: {
            full_name: formData.fullName.trim(),
            phone: formData.phone.trim(),
          },
        },
      );

      if (signUpError) {
        await AsyncStorage.removeItem(PENDING_AUTH_ROLE_KEY);
        const failure = mapAuthError(signUpError);
        if (failure.category === 'already_registered') {
          showConfirmDialog(
            failure.title,
            failure.message,
            () => router.push({ pathname: "/auth/signin", params: { role: selectedRole } }),
          );
        } else {
          showError(failure.title, failure.message);
        }
        return;
      }

      if (data.user?.identities?.length === 0) {
        await AsyncStorage.removeItem(PENDING_AUTH_ROLE_KEY);
        const failure = mapAuthError({ code: 'user_already_exists' });
        showConfirmDialog(
          failure.title,
          failure.message,
          () => router.push({ pathname: "/auth/signin", params: { role: selectedRole } }),
        );
        return;
      }

      await AsyncStorage.multiSet([
        ["pendingUserData", JSON.stringify({
          email: normalizeEmail(formData.email),
          fullName: formData.fullName.trim(),
          role: selectedRole,
          phone: formData.phone.trim(),
        })],
        ["tempUserEmail", normalizeEmail(formData.email)],
        ["tempUserRole", selectedRole],
      ]);

      if (data.session) {
        const { error: completionError } =
          await authService.completeSignup(selectedRole);
        if (completionError) {
          throw completionError;
        }

        await AsyncStorage.removeItem(PENDING_AUTH_ROLE_KEY);
        await AsyncStorage.multiRemove(['pendingUserData', 'tempUserEmail', 'tempUserRole']);
        await refreshAuthState();
        showSuccess('Account Created', 'Your account was created successfully.');
        router.replace("/app-entry");
      } else {
        setShowOtpModal(true);
      }
    } catch (error) {
      logAuthError('Sign up failed', error);
      const failure = mapAuthError(error);
      showError(failure.title, failure.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSocialLogin = async (provider: 'Google' | 'Apple' | 'Facebook') => {
    if (!selectedRole) {
      router.replace("/auth/role-selection");
      return;
    }
    if (!isAuthConfigured()) {
      showError("Sign Up Failed", "Supabase is not configured. Please try again later.");
      return;
    }

    try {
      setLoading(true);
      await AsyncStorage.setItem(PENDING_AUTH_ROLE_KEY, selectedRole);
      const providerName = provider.toLowerCase() as 'google' | 'apple' | 'facebook';
      const redirectTo = ExpoLinking.createURL('auth/signin', {
        queryParams: { role: selectedRole },
      });
      const result = await startSocialAuth(providerName, redirectTo);
      if (result.type !== 'success') {
        await AsyncStorage.removeItem(PENDING_AUTH_ROLE_KEY);
      }
    } catch (error) {
      logAuthError(`${provider} sign-up failed`, error);
      await AsyncStorage.removeItem(PENDING_AUTH_ROLE_KEY);
      const failure = mapAuthError(error);
      showError(failure.title, failure.message);
    } finally {
      setLoading(false);
    }
  };

  if (!selectedRole) return null;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <AuthBackButton />
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          {/* Logo and Title */}
          <View style={styles.header}>
            <Image
              source={require('../../../assets/images/logo.png')}
              style={styles.logo}
              resizeMode="contain"
            />
            <Text style={styles.title}>Sign Up</Text>
          </View>

          {/* Full Name Field */}
          <View style={styles.inputContainer}>
            <View style={styles.inputWrapper}>
              <Ionicons name="person-outline" size={20} color="#9CA3AF" style={styles.leftIcon} />
              <TextInput
                style={styles.input}
                value={formData.fullName}
                onChangeText={(value) => handleInputChange("fullName", value)}
                maxLength={MAX_AUTH_NAME_LENGTH}
                placeholder="Full Name"
                placeholderTextColor="#9CA3AF"
              />
            </View>
          </View>

          {/* Email Field */}
          <View style={styles.inputContainer}>
            <View style={styles.inputWrapper}>
              <EmailIcon size={20} color="#9CA3AF" style={styles.leftIcon} />
              <TextInput
                style={styles.input}
                value={formData.email}
                onChangeText={(value) => handleInputChange("email", value)}
                placeholder="Email"
                placeholderTextColor="#9CA3AF"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={MAX_AUTH_EMAIL_LENGTH}
              />
            </View>
          </View>

          {/* Phone Number Field */}
          <View style={styles.inputContainer}>
            <View style={styles.inputWrapper}>
              <Ionicons name="call-outline" size={20} color="#9CA3AF" style={styles.leftIcon} />
              <TextInput
                style={styles.input}
                value={formData.phone}
                onChangeText={(value) => handleInputChange("phone", value)}
                placeholder="Phone number"
                placeholderTextColor="#9CA3AF"
                keyboardType="phone-pad"
                maxLength={MAX_AUTH_PHONE_LENGTH}
              />
            </View>
          </View>

          {/* Password Field */}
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
                maxLength={MAX_AUTH_PASSWORD_LENGTH}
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

          {/* Confirm Password Field */}
          <View style={styles.inputContainer}>
            <View style={styles.inputWrapper}>
              <LockIcon size={20} color="#9CA3AF" style={styles.leftIcon} />
              <TextInput
                style={styles.input}
                value={formData.confirmPassword}
                onChangeText={(value) => handleInputChange("confirmPassword", value)}
                placeholder="Confirm Password"
                placeholderTextColor="#9CA3AF"
                secureTextEntry={!showConfirmPassword}
                maxLength={MAX_AUTH_PASSWORD_LENGTH}
              />
              <TouchableOpacity
                onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                style={styles.rightIcon}
              >
                <Ionicons
                  name={showConfirmPassword ? "eye-off-outline" : "eye-outline"}
                  size={20}
                  color="#9CA3AF"
                />
              </TouchableOpacity>
            </View>
          </View>


          {/* Sign Up Button */}
          <TouchableOpacity
            style={[styles.signUpButton, loading && styles.signUpButtonDisabled]}
            onPress={handleSignUp}
            disabled={loading}
          >
            <Text style={styles.signUpButtonText}>
              {loading ? "Creating Account..." : "Sign Up"}
            </Text>
          </TouchableOpacity>

          {/* Terms of Service */}
          <View style={styles.termsContainer}>
            <Text style={styles.termsText}>
              By clicking the button above you agree to the Brill Prime{" "}
              <Text style={styles.termsLink}>Terms of Service</Text> and{" "}
              <Text style={styles.termsLink}>Privacy Policy</Text>
            </Text>
          </View>

          {/* Divider */}
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or continue with</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Social Login Buttons */}
          <View style={styles.socialContainer}>
            <TouchableOpacity
              style={styles.socialButton}
              onPress={() => handleSocialLogin("Google")}
              disabled={loading}
            >
              <Image
                source={{ uri: socialProviderImages.google }}
                style={{ width: 24, height: 24, tintColor: "#DB4437" }}
                resizeMode="contain"
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.socialButton}
              onPress={() => handleSocialLogin("Apple")}
              disabled={loading}
            >
              <Image
                source={{ uri: socialProviderImages.apple }}
                style={{ width: 24, height: 24, tintColor: "#000000" }}
                resizeMode="contain"
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.socialButton}
              onPress={() => handleSocialLogin("Facebook")}
              disabled={loading}
            >
              <Image
                source={{ uri: socialProviderImages.facebook }}
                style={{ width: 24, height: 24, tintColor: "#1877F2" }}
                resizeMode="contain"
              />
            </TouchableOpacity>
          </View>

          {/* Sign In Link */}
          <View style={styles.signInContainer}>
            <Text style={styles.signInText}>Already have an account? </Text>
            <TouchableOpacity onPress={() => router.push({
              pathname: "/auth/signin",
              params: { role: selectedRole },
            })}>
              <Text style={styles.signInLink}>Sign In</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* Email verification sent modal */}
      <AlertModal
        visible={showOtpModal}
        type="success"
        title="Check your email"
        message={`A 6-digit verification code was sent to ${normalizeEmail(formData.email)}. Enter it on the next screen to verify your account.`}
        onClose={() => {
          setShowOtpModal(false);
          router.push({
            pathname: "/auth/verify-email",
            params: {
              email: normalizeEmail(formData.email),
              role: selectedRole,
            },
          });
        }}
        confirmText="Continue"
      />
    </KeyboardAvoidingView>
  );
}

const PRIMARY_COLOR = "rgb(11, 26, 81)";
const GRAY_600 = "#6B7280";

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  scrollView: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 24,
    paddingVertical: 32,
    maxWidth: 400,
    alignSelf: "center",
    width: "100%",
  },
  header: {
    alignItems: "center",
    marginBottom: 24,
  },
  logo: {
    width: 80,
    height: 64,
    marginBottom: 8,
  },
  title: {
    fontSize: 24,
    fontWeight: "800",
    color: PRIMARY_COLOR,
    textAlign: "center",
  },
  inputContainer: {
    marginBottom: 16,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 25,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  leftIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: "#111827",
  },
  rightIcon: {
    marginLeft: 12,
  },
  signUpButton: {
    backgroundColor: PRIMARY_COLOR,
    borderRadius: 25,
    paddingVertical: 16,
    alignItems: "center",
    marginBottom: 16,
  },
  signUpButtonDisabled: {
    backgroundColor: "#9CA3AF",
    opacity: 0.7,
  },
  signUpButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "500",
  },
  termsContainer: {
    alignItems: "center",
    marginBottom: 32,
    paddingHorizontal: 16,
  },
  termsText: {
    fontSize: 14,
    color: GRAY_600,
    textAlign: "center",
    lineHeight: 20,
    maxWidth: 256,
  },
  termsLink: {
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "#000000",
  },
  dividerText: {
    paddingHorizontal: 8,
    fontSize: 14,
    color: "rgb(19, 19, 19)",
    fontWeight: "300",
  },
  socialContainer: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 20,
    marginBottom: 20,
  },
  socialButton: {
    width: 56,
    height: 56,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  signInContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  signInText: {
    fontSize: 14,
    color: "rgb(19, 19, 19)",
    fontWeight: "300",
  },
  signInLink: {
    fontSize: 14,
    color: PRIMARY_COLOR,
    fontWeight: "700",
  },
});