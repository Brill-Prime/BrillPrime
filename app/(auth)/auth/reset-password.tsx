import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { useAlert } from '../../../components/AlertProvider';
import {
  authService,
  isAuthConfigured,
} from '../../../features/auth/authService';
import { logAuthError, mapAuthError } from '../../../features/auth/authErrors';
import {
  useAuthStatus,
} from '../../../features/auth/authStatus';
import {
  MAX_AUTH_PASSWORD_LENGTH,
  validatePasswordResetForm,
} from '../../../features/auth/authValidation';
import { isUserRole } from '../../../features/auth/routeGuard';

const PRIMARY_COLOR = 'rgb(11, 26, 81)';
const GRAY_600 = '#6B7280';
const RECOVERY_CHECK_TIMEOUT_MS = 30000;

export default function ResetPasswordScreen() {
  const router = useRouter();
  const { role: roleParam } = useLocalSearchParams<{ role?: string }>();
  const role = isUserRole(roleParam) ? roleParam : null;
  const { showSuccess } = useAlert();
  const {
    passwordRecoveryStatus,
    completePasswordRecovery,
    signOut,
  } = useAuthStatus();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [passwordUpdated, setPasswordUpdated] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [timedOutRecoveryStatus, setTimedOutRecoveryStatus] = useState<
    'checking' | 'processing' | null
  >(null);

  useEffect(() => {
    if (
      passwordRecoveryStatus !== 'checking' &&
      passwordRecoveryStatus !== 'processing'
    ) {
      return;
    }

    const timeout = setTimeout(
      () => setTimedOutRecoveryStatus(passwordRecoveryStatus),
      RECOVERY_CHECK_TIMEOUT_MS,
    );
    return () => clearTimeout(timeout);
  }, [passwordRecoveryStatus]);

  const navigateToSignIn = () => {
    if (role) {
      router.replace({ pathname: '/auth/signin', params: { role } });
    } else {
      router.replace('/auth/role-selection');
    }
  };

  const navigateToRequestLink = () => {
    if (role) {
      router.replace({ pathname: '/auth/forgot-password', params: { role } });
    } else {
      router.replace('/auth/role-selection');
    }
  };

  const handleUpdatePassword = async () => {
    setErrorMessage('');
    if (passwordRecoveryStatus !== 'ready') {
      setErrorMessage('Open a valid password reset link before setting a new password.');
      return;
    }

    if (!passwordUpdated) {
      const validationError = validatePasswordResetForm(password, confirmPassword);
      if (validationError) {
        setErrorMessage(validationError);
        return;
      }
    }

    if (!isAuthConfigured()) {
      setErrorMessage('Supabase is not configured. Please try again later.');
      return;
    }

    setIsLoading(true);
    let didUpdatePassword = passwordUpdated;
    try {
      if (!didUpdatePassword) {
        const { error } = await authService.updatePassword(password);
        if (error) {
          throw error;
        }
        didUpdatePassword = true;
        setPasswordUpdated(true);
      }

      await signOut();
      completePasswordRecovery();
      showSuccess(
        'Password Updated',
        'Your password has been updated. Sign in with your new password.',
      );
      navigateToSignIn();
    } catch (error: unknown) {
      logAuthError(
        didUpdatePassword
          ? 'Password was updated but sign-out failed'
          : 'Password update failed',
        error,
      );
      setErrorMessage(
        didUpdatePassword
          ? 'Your password was updated, but we could not finish signing you out. Try again to continue.'
          : mapAuthError(error).message,
      );
    } finally {
      setIsLoading(false);
    }
  };

  const recoveryCheckPending =
    passwordRecoveryStatus === 'checking' ||
    passwordRecoveryStatus === 'processing';
  const recoveryCheckTimedOut =
    recoveryCheckPending && timedOutRecoveryStatus === passwordRecoveryStatus;
  const recoveryUnavailable =
    passwordRecoveryStatus === 'failed' ||
    passwordRecoveryStatus === 'idle' ||
    recoveryCheckTimedOut;
  const recoveryComplete = passwordRecoveryStatus === 'completed';

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Image
            source={require('../../../assets/images/logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <Text style={styles.title}>
            {recoveryComplete ? 'Password Updated' : 'Set a New Password'}
          </Text>
          <Text style={styles.subtitle}>
            {recoveryComplete
              ? 'You can now sign in with your new password.'
              : 'Choose a new password for your account.'}
          </Text>
        </View>

        {recoveryCheckPending && !recoveryCheckTimedOut ? (
          <View style={styles.statusContainer}>
            <ActivityIndicator size="large" color={PRIMARY_COLOR} />
            <Text style={styles.statusText}>Checking your password reset link...</Text>
          </View>
        ) : null}

        {recoveryUnavailable ? (
          <View style={styles.statusContainer}>
            <Text style={styles.errorText}>
              This password reset link is invalid or expired. Request a new link and try again.
            </Text>
            <TouchableOpacity
              style={styles.sendButton}
              onPress={navigateToRequestLink}
            >
              <Text style={styles.sendButtonText}>Request a New Link</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={navigateToSignIn}>
              <Text style={styles.linkText}>Back to Sign In</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {passwordRecoveryStatus === 'ready' ? (
          <>
            <View style={styles.inputContainer}>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="New password"
                placeholderTextColor="#9CA3AF"
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={MAX_AUTH_PASSWORD_LENGTH}
                editable={!isLoading && !passwordUpdated}
                textContentType="newPassword"
                autoComplete="new-password"
              />
            </View>
            <View style={styles.inputContainer}>
              <TextInput
                style={styles.input}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Confirm new password"
                placeholderTextColor="#9CA3AF"
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={MAX_AUTH_PASSWORD_LENGTH}
                editable={!isLoading && !passwordUpdated}
                textContentType="newPassword"
                autoComplete="new-password"
              />
            </View>

            {errorMessage ? (
              <Text accessibilityRole="alert" style={styles.errorText}>
                {errorMessage}
              </Text>
            ) : null}

            <TouchableOpacity
              style={[styles.sendButton, isLoading && styles.disabledButton]}
              onPress={handleUpdatePassword}
              disabled={isLoading}
            >
              <Text style={styles.sendButtonText}>
                {isLoading
                  ? passwordUpdated
                    ? 'Signing Out...'
                    : 'Updating...'
                  : passwordUpdated
                    ? 'Continue to Sign In'
                    : 'Update Password'}
              </Text>
            </TouchableOpacity>
          </>
        ) : null}

        {recoveryComplete ? (
          <TouchableOpacity style={styles.sendButton} onPress={navigateToSignIn}>
            <Text style={styles.sendButtonText}>Sign In</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollView: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 24,
    paddingVertical: 32,
    maxWidth: 400,
    alignSelf: 'center',
    width: '100%',
    justifyContent: 'center',
    flexGrow: 1,
  },
  header: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logo: {
    width: 80,
    height: 64,
    marginBottom: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: PRIMARY_COLOR,
    textAlign: 'center',
    marginBottom: 16,
  },
  subtitle: {
    fontSize: 16,
    color: GRAY_600,
    textAlign: 'center',
    lineHeight: 24,
    paddingHorizontal: 16,
  },
  statusContainer: {
    alignItems: 'center',
    gap: 20,
  },
  statusText: {
    color: GRAY_600,
    fontSize: 16,
    textAlign: 'center',
  },
  inputContainer: {
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 25,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: '#111827',
  },
  sendButton: {
    backgroundColor: PRIMARY_COLOR,
    borderRadius: 25,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 20,
    width: '100%',
  },
  disabledButton: {
    backgroundColor: 'rgba(11, 26, 81, 0.5)',
  },
  sendButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '500',
  },
  errorText: {
    color: '#B42318',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 12,
  },
  linkText: {
    fontSize: 14,
    color: PRIMARY_COLOR,
    fontWeight: '700',
    padding: 12,
  },
});
