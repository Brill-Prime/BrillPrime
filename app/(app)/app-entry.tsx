import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { useAuthStatus } from '../../features/auth/authStatus';
import { getHomeRoute } from '../../lib/homeNavigation';

export default function AppEntryScreen() {
  const router = useRouter();
  const { initialized, profileReady, session, role } = useAuthStatus();

  useEffect(() => {
    if (!initialized || !profileReady || !session || !role) {
      return;
    }

    router.replace(getHomeRoute(role));
  }, [initialized, profileReady, role, router, session]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#4682B4" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
});
