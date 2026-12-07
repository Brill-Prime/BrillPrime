import { useEffect } from 'react';
import { BackHandler, Platform, TouchableOpacity, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

export default function AuthBackButton() {
  const router = useRouter();

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      router.replace('/auth/role-selection');
      return true;
    });

    return () => subscription.remove();
  }, [router]);

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel="Back to role selection"
      onPress={() => router.replace('/auth/role-selection')}
      style={styles.button}
      hitSlop={8}
    >
      <Ionicons name="arrow-back" size={24} color="#0B1A51" />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 50 : 16,
    left: 20,
    zIndex: 10,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
