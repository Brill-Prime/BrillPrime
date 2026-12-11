import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { authService, isAuthConfigured } from '../../../features/auth/authService';
import { useAuthStatus } from '../../../features/auth/authStatus';
import { isUserRole, type UserRole } from '../../../features/auth/routeGuard';
import { logAuthError, mapAuthError } from '../../../features/auth/authErrors';
import {
  normalizeEmail,
  SIGNUP_OTP_LENGTH,
  validateSignupOtp,
} from '../../../features/auth/authValidation';
import { useAlert } from '../../../components/AlertProvider';

interface PendingUserData {
  email?: unknown;
  role?: unknown;
}

export default function VerifyEmailScreen() {
  const router = useRouter();
  const { email: emailParam, role: roleParam } =
    useLocalSearchParams<{ email?: string; role?: string }>();
  const { showSuccess } = useAlert();
  const { session, refreshAuthState } = useAuthStatus();
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [requestedRole, setRequestedRole] = useState<UserRole | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let active = true;

    const loadPendingVerification = async () => {
      const value = await AsyncStorage.getItem('pendingUserData');
      const pending = value ? (JSON.parse(value) as PendingUserData) : null;
      const pendingEmail =
        typeof emailParam === 'string' && emailParam
          ? emailParam
          : typeof pending?.email === 'string'
            ? pending.email
            : session?.user.email ?? '';

      if (!pendingEmail && !session) {
        router.replace('/auth/role-selection');
        return;
      }

      if (active) {
        setEmail(normalizeEmail(pendingEmail));
        setRequestedRole(
          isUserRole(roleParam)
            ? roleParam
            : isUserRole(pending?.role)
              ? pending.role
              : null,
        );
      }
    };

    void loadPendingVerification().catch((error: unknown) => {
      logAuthError('Unable to load pending verification', error);
      Alert.alert('Error', 'Unable to load your verification details. Please try again.');
    });

    return () => {
      active = false;
    };
  }, [emailParam, roleParam, router, session]);

  const completeVerifiedSignup = async (): Promise<boolean> => {
    const { data, error } = await authService.getSession();
    if (error) {
      throw error;
    }
    if (!data.session) {
      Alert.alert(
        'Verification incomplete',
        'Your email verification could not be completed. Please try again.',
      );
      return false;
    }

    await refreshAuthState();
    const { data: profile, error: profileError } =
      await authService.getProfileRole(data.session.user.id);
    if (profileError) {
      throw profileError;
    }
    if (!isUserRole(profile?.role)) {
      throw new Error('Your account role could not be loaded. Please try again.');
    }

    await AsyncStorage.multiRemove(['pendingUserData', 'tempUserEmail', 'tempUserRole']);
    showSuccess('Email Verified', 'Your account is ready to use.');
    router.replace('/app-entry');
    return true;
  };

  const verifyCode = async () => {
    const validationError = validateSignupOtp(token);
    if (validationError) {
      Alert.alert('Invalid verification code', validationError);
      return;
    }
    if (!email) {
      Alert.alert(
        'Verification failed',
        'Your email address could not be loaded. Please sign in and try again.',
      );
      return;
    }
    if (!isAuthConfigured()) {
      Alert.alert('Verification failed', 'Supabase is not configured. Please try again later.');
      return;
    }

    setIsLoading(true);
    try {
      const { error } = await authService.verifySignupOtp(normalizeEmail(email), token);
      if (error) {
        Alert.alert('Verification failed', mapAuthError(error).message);
        return;
      }
      await completeVerifiedSignup();
    } catch (error: unknown) {
      logAuthError('Email OTP verification failed', error);
      Alert.alert('Verification failed', mapAuthError(error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const continueAfterLinkVerification = async () => {
    if (!isAuthConfigured()) {
      Alert.alert('Verification failed', 'Supabase is not configured. Please try again later.');
      return;
    }

    setIsLoading(true);
    try {
      await completeVerifiedSignup();
    } catch (error: unknown) {
      logAuthError('Email verification check failed', error);
      Alert.alert('Verification failed', mapAuthError(error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const resendVerificationCode = async () => {
    if (!isAuthConfigured() || !email) {
      Alert.alert(
        'Unable to send code',
        'Your email address could not be loaded. Please sign in and try again.',
      );
      return;
    }

    setIsLoading(true);
    try {
      const { error } = await authService.resendSignupVerification(
        normalizeEmail(email),
      );
      Alert.alert(
        error ? 'Unable to send code' : 'Code sent',
        error
          ? mapAuthError(error).message
          : `A new verification code was sent to ${email}.`,
      );
    } catch (error: unknown) {
      logAuthError('Unable to resend verification email', error);
      Alert.alert('Unable to send code', mapAuthError(error).message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <Image
        source={require('../../../assets/images/logo.png')}
        style={styles.logo}
        resizeMode="contain"
      />
      <Text style={styles.title}>Verify your email</Text>
      <Text style={styles.message}>
        Enter the 6-digit verification code sent to {email || 'your email address'}.
      </Text>
      <TextInput
        style={styles.codeInput}
        value={token}
        onChangeText={(value) =>
          setToken(value.replace(/\D/g, '').slice(0, SIGNUP_OTP_LENGTH))
        }
        placeholder="000000"
        placeholderTextColor="#9CA3AF"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={SIGNUP_OTP_LENGTH}
        editable={!isLoading}
        accessibilityLabel="Six-digit email verification code"
        textAlign="center"
      />
      <TouchableOpacity
        style={styles.primaryButton}
        onPress={verifyCode}
        disabled={isLoading}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>{isLoading ? 'Verifying...' : 'Verify code'}</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={resendVerificationCode} disabled={isLoading}>
        <Text style={styles.resendText}>
          {isLoading ? 'Please wait...' : 'Resend verification code'}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={continueAfterLinkVerification}
        disabled={isLoading}
      >
        <Text style={styles.linkText}>Already verified? Continue</Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() =>
          requestedRole
            ? router.replace({
                pathname: '/auth/signin',
                params: { role: requestedRole },
              })
            : router.replace('/auth/role-selection')
        }
        disabled={isLoading}
      >
        <Text style={styles.signInText}>Back to sign in</Text>
      </TouchableOpacity>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
    backgroundColor: '#fff',
  },
  logo: { width: 100, height: 80, marginBottom: 28 },
  title: { color: '#0B1A51', fontSize: 24, fontWeight: '700', marginBottom: 16 },
  message: {
    color: '#4B5563',
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    marginBottom: 24,
  },
  codeInput: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 20,
    color: '#111827',
    fontSize: 24,
    fontWeight: '600',
    letterSpacing: 10,
    marginBottom: 20,
  },
  primaryButton: {
    width: '100%',
    borderRadius: 24,
    padding: 16,
    alignItems: 'center',
    backgroundColor: '#0B1A51',
    marginBottom: 12,
  },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  resendText: { color: '#0B1A51', fontSize: 15, fontWeight: '600', padding: 12 },
  linkText: { color: '#4B5563', fontSize: 14, padding: 8 },
  signInText: { color: '#6B7280', fontSize: 14, padding: 12 },
});
