import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandText } from '../components/BrandText';
import { colors, spacing, typography } from '../constants/theme';
import { getHomeRoute, type HomeRole } from '../lib/homeNavigation';
import { signInForHomeRole, signUpForHomeRole } from '../lib/home/homeAuthService';
import { useHomeAuth } from '../lib/home/HomeAuthContext';

type AuthMode = 'signIn' | 'signUp';

const roles: { value: HomeRole; label: string }[] = [
  { value: 'consumer', label: 'Consumer' },
  { value: 'merchant', label: 'Merchant' },
  { value: 'driver', label: 'Driver' },
];

export default function AppEntryScreen() {
  const router = useRouter();
  const { session, profile, isLoading, error, refreshProfile } = useHomeAuth();
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('signIn');
  const [role, setRole] = useState<HomeRole>('consumer');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formMessage, setFormMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isLoading || !session || !profile) return;
    router.replace(getHomeRoute(profile.role));
  }, [isLoading, profile, router, session]);

  const submitAuth = async () => {
    if (submitting) return;
    setSubmitting(true);
    setFormError(null);
    setFormMessage(null);

    try {
      if (authMode === 'signIn') {
        await signInForHomeRole(role, email, password);
      } else {
        const { confirmationRequired } = await signUpForHomeRole(role, email, password, fullName, phone);
        setAuthMode('signIn');
        setPassword('');
        setFormMessage(
          confirmationRequired
            ? 'Account created. Verify your email, then sign in to continue.'
            : 'Account created. Signing you in…',
        );
      }
    } catch (authError) {
      setFormError(authError instanceof Error ? authError.message : 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const openAuth = () => {
    setShowAuth(true);
    setFormError(null);
    setFormMessage(null);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {isLoading ? (
          <ActivityIndicator size="large" color={colors.primary} />
        ) : session ? (
          profile ? (
            <ActivityIndicator size="large" color={colors.primary} />
          ) : error ? (
            <>
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity onPress={() => void refreshProfile()} style={styles.retryButton}>
                <Text style={styles.retryText}>Retry</Text>
              </TouchableOpacity>
            </>
          ) : (
            <ActivityIndicator size="large" color={colors.primary} />
          )
        ) : (
          <>
            <BrandText weight="bold" style={styles.title}>
              BrillPrime Coming soon!...
            </BrandText>
            {!showAuth ? (
              <TouchableOpacity onPress={openAuth} style={styles.primaryButton} accessibilityRole="button">
                <Text style={styles.primaryButtonText}>Sign in or choose a role</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.authPanel}>
                <Text style={styles.panelTitle}>
                  {authMode === 'signIn' ? 'Sign in to your account' : 'Create your account'}
                </Text>

                <View style={styles.roleList}>
                  {roles.map((item) => (
                    <TouchableOpacity
                      key={item.value}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: role === item.value }}
                      onPress={() => setRole(item.value)}
                      style={[styles.roleOption, role === item.value && styles.selectedRole]}
                    >
                      <Text style={[styles.roleText, role === item.value && styles.selectedRoleText]}>
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {authMode === 'signUp' && (
                  <>
                    <TextInput
                      value={fullName}
                      onChangeText={setFullName}
                      placeholder="Full name"
                      autoCapitalize="words"
                      style={styles.input}
                      accessibilityLabel="Full name"
                    />
                    <TextInput
                      value={phone}
                      onChangeText={setPhone}
                      placeholder="Phone (optional)"
                      keyboardType="phone-pad"
                      style={styles.input}
                      accessibilityLabel="Phone number"
                    />
                  </>
                )}
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="Email"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  style={styles.input}
                  accessibilityLabel="Email"
                />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Password"
                  secureTextEntry
                  autoComplete={authMode === 'signIn' ? 'current-password' : 'new-password'}
                  style={styles.input}
                  accessibilityLabel="Password"
                />

                {formError ? <Text style={styles.errorText}>{formError}</Text> : null}
                {formMessage ? <Text style={styles.messageText}>{formMessage}</Text> : null}
                {error && !formError ? <Text style={styles.errorText}>{error}</Text> : null}

                <TouchableOpacity
                  onPress={() => void submitAuth()}
                  disabled={submitting}
                  style={[styles.primaryButton, submitting && styles.disabledButton]}
                  accessibilityRole="button"
                >
                  {submitting ? (
                    <ActivityIndicator color={colors.white} />
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      {authMode === 'signIn' ? 'Sign in' : 'Create account'}
                    </Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    setAuthMode(authMode === 'signIn' ? 'signUp' : 'signIn');
                    setFormError(null);
                    setFormMessage(null);
                  }}
                  style={styles.textButton}
                >
                  <Text style={styles.textButtonText}>
                    {authMode === 'signIn' ? 'New here? Create an account' : 'Already registered? Sign in'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setShowAuth(false)} style={styles.textButton}>
                  <Text style={styles.textButtonText}>Back</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  keyboardView: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  title: {
    color: colors.primary,
    fontSize: typography.fontSize.title,
    lineHeight: typography.lineHeight.title,
  },
  errorText: {
    color: '#b00020',
    fontSize: 16,
    textAlign: 'center',
  },
  messageText: {
    color: colors.primary,
    fontSize: 14,
    textAlign: 'center',
  },
  authPanel: {
    width: '100%',
    maxWidth: 420,
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  panelTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  roleList: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  roleOption: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.inactive,
    borderRadius: 8,
    paddingHorizontal: spacing.xs,
  },
  selectedRole: {
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  roleText: {
    color: colors.mutedText,
    fontWeight: '600',
  },
  selectedRoleText: {
    color: colors.primary,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.inactive,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    color: colors.text,
    backgroundColor: colors.white,
  },
  primaryButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: 8,
    backgroundColor: colors.primary,
    marginTop: spacing.sm,
  },
  primaryButtonText: {
    color: colors.white,
    fontWeight: '700',
    fontSize: 16,
  },
  disabledButton: {
    opacity: 0.65,
  },
  textButton: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textButtonText: {
    color: colors.primary,
    fontWeight: '600',
  },
  retryButton: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  retryText: {
    color: colors.background,
    fontWeight: '600',
  },
});
