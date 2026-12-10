import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandText } from '../components/BrandText';
import { colors, spacing, typography } from '../constants/theme';
import { useHomeAuth } from './_components/HomeAuthContext';

export default function AppEntryScreen() {
  const router = useRouter();
  const { session, profile, isLoading, error, refreshProfile } = useHomeAuth();

  useEffect(() => {
    if (isLoading || !session || !profile) return;
    switch (profile.role) {
      case 'consumer':
        router.replace('/home/consumer');
        break;
      case 'merchant':
        router.replace('/home/merchant');
        break;
      case 'driver':
        router.replace('/home/driver');
        break;
    }
  }, [isLoading, profile, router, session]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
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
          <BrandText weight="bold" style={styles.title}>
            BrillPrime Coming soon!...
          </BrandText>
        )}
      </View>
      {/* TODO: Replace this placeholder after onboarding scope is approved. */}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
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
