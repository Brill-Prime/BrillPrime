import React from 'react';
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';

import { useAuthStatus } from '../../../features/auth/authStatus';

export default function VerificationPendingScreen() {
  const router = useRouter();
  const { role, verificationStatus, signOut } = useAuthStatus();

  const handleSignOut = async () => {
    await signOut();
    router.replace('/auth/role-selection');
  };

  return (
    <View style={styles.container}>
      <Image
        source={require('../../../assets/images/logo.png')}
        style={styles.logo}
        resizeMode="contain"
      />
      <Text style={styles.title}>Verification Pending</Text>
      <Text style={styles.message}>
        Your {role === 'merchant' ? 'merchant' : 'driver'} account is awaiting approval.
        {verificationStatus === 'approved'
          ? ' This status should update automatically.'
          : ' You will be notified when it is approved.'}
      </Text>
      <TouchableOpacity
        style={styles.signOutButton}
        onPress={() => void handleSignOut()}
        accessibilityRole="button"
        accessibilityLabel="Sign out"
      >
        <Text style={styles.signOutText}>Sign Out</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    backgroundColor: '#FFFFFF',
  },
  logo: {
    width: 100,
    height: 80,
    marginBottom: 28,
  },
  title: {
    color: '#0B1A51',
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 16,
  },
  message: {
    color: '#4B5563',
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    marginBottom: 28,
  },
  signOutButton: {
    width: '100%',
    borderRadius: 24,
    padding: 16,
    alignItems: 'center',
    backgroundColor: '#0B1A51',
  },
  signOutText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 16,
  },
});
