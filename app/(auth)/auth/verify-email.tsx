import React, { useEffect, useState } from 'react';
import { Alert, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { authService, isAuthConfigured } from '../../../features/auth/authService';
import { useAuthStatus } from '../../../features/auth/authStatus';
import { isUserRole, type UserRole } from '../../../features/auth/routeGuard';
import { logAuthError, mapAuthError } from '../../../features/auth/authErrors';
import { normalizeEmail } from '../../../features/auth/authValidation';
import { useAlert } from '../../../components/AlertProvider';

export default function VerifyEmailScreen() {
  const router = useRouter();
  const { showSuccess } = useAlert();
  const { session, refreshAuthState } = useAuthStatus();
  const [email, setEmail] = useState('');
  const [requestedRole, setRequestedRole] = useState<UserRole | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem('pendingUserData')
      .then((value) => {
        if (!value && !session) {
          router.replace('/auth/role-selection');
          return;
        }
        const pending = value ? JSON.parse(value) as { email?: string; role?: unknown } : null;
        setEmail(pending?.email ?? session?.user.email ?? '');
        setRequestedRole(isUserRole(pending?.role) ? pending.role : null);
      })
      .catch((error: unknown) => {
        logAuthError('Unable to load pending verification', error);
        Alert.alert('Error', 'Unable to load your verification details. Please sign up again.');
      });
  }, [router, session]);

  const finishVerification = async () => {
    if (!isAuthConfigured()) {
      Alert.alert('Verification failed', 'Supabase is not configured. Please try again later.');
      return;
    }

    setIsLoading(true);
    try {
      const { data, error } = await authService.getSession();
      if (error || !data.session) {
        Alert.alert(
          'Not verified yet',
          error
            ? mapAuthError(error).message
            : 'Open the verification link in your email, then try again.',
        );
        return;
      }

      await refreshAuthState();
      const { data: profile, error: profileError } =
        await authService.getProfileRole(data.session.user.id);
      if (profileError || !isUserRole(profile?.role)) {
        Alert.alert(
          'Verification failed',
          profileError
            ? mapAuthError(profileError).message
            : 'Your account role could not be loaded. Please try again.',
        );
        return;
      }

      await AsyncStorage.removeItem('pendingUserData');
      await AsyncStorage.removeItem('tempUserEmail');
      await AsyncStorage.removeItem('tempUserRole');
      showSuccess('Email Verified', 'Your account is ready to use.');
      router.replace('/app-entry');
    } catch (error: unknown) {
      logAuthError('Email verification check failed', error);
      Alert.alert('Verification failed', mapAuthError(error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const resendVerification = async () => {
    if (!isAuthConfigured() || !email) {
      Alert.alert('Unable to send link', 'Your email address could not be loaded. Please sign up again.');
      return;
    }

    setIsLoading(true);
    try {
      const { error } = await authService.resendSignupVerification(
        normalizeEmail(email),
      );
      Alert.alert(
        error ? 'Unable to send link' : 'Link sent',
        !error
          ? `A new verification link was sent to ${email}.`
          : mapAuthError(error).message,
      );
    } catch (error: unknown) {
      logAuthError('Unable to resend verification email', error);
      Alert.alert('Unable to send link', mapAuthError(error).message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Image source={require('../../../assets/images/logo.png')} style={styles.logo} resizeMode="contain" />
      <Text style={styles.title}>Verify your email</Text>
      <Text style={styles.message}>
        Supabase sent a verification link to {email || 'your email address'}. Open the link, return here, and tap below.
      </Text>
      <TouchableOpacity style={styles.primaryButton} onPress={finishVerification} disabled={isLoading}>
        <Text style={styles.buttonText}>{isLoading ? 'Checking...' : "I've verified my email"}</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={resendVerification} disabled={isLoading}>
        <Text style={styles.resendText}>Resend verification link</Text>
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
    </View>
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
  message: { color: '#4B5563', fontSize: 16, lineHeight: 24, textAlign: 'center', marginBottom: 28 },
  primaryButton: {
    width: '100%',
    borderRadius: 24,
    padding: 16,
    alignItems: 'center',
    backgroundColor: '#0B1A51',
    marginBottom: 20,
  },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  resendText: { color: '#0B1A51', fontSize: 15, fontWeight: '600', padding: 12 },
  signInText: { color: '#6B7280', fontSize: 14, padding: 12 },
});
