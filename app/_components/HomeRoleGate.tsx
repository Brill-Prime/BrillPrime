import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';

import { useHomeAuth, type HomeRole } from './HomeAuthContext';

export function HomeRoleGate({ role, children }: { role: HomeRole; children: React.ReactNode }) {
  const router = useRouter();
  const { session, profile, isLoading, error, refreshProfile } = useHomeAuth();

  useEffect(() => {
    if (isLoading) return;
    if (!session) {
      router.replace('/app-entry');
      return;
    }
    if (profile && profile.role !== role) {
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
    }
  }, [isLoading, profile, role, router, session]);

  if (isLoading || (!session && !error) || (profile && profile.role !== role)) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#4682B4" />
      </View>
    );
  }

  if (error || !profile) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error || 'Your Home profile could not be loaded.'}</Text>
        <TouchableOpacity onPress={() => void refreshProfile()} style={styles.retryButton}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    padding: 24,
  },
  errorText: {
    color: '#b00020',
    fontSize: 16,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#4682B4',
  },
  retryText: {
    color: '#fff',
    fontWeight: '600',
  },
});
