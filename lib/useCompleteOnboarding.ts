import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';

import { useLaunchStatus } from './launchStatus';
import { saveOnboardingCompleted } from './onboardingStorage';

export function useCompleteOnboarding() {
  const router = useRouter();
  const { setOnboardingCompleted } = useLaunchStatus();
  const [saving, setSaving] = useState(false);

  const completeOnboarding = useCallback(async () => {
    if (saving) {
      return;
    }

    setSaving(true);
    try {
      const saved = await saveOnboardingCompleted();
      if (!saved) {
        Alert.alert(
          'Could not save your progress',
          'Please try again. Onboarding will be shown the next time you open the app.',
        );
        return;
      }

      setOnboardingCompleted(true);
      router.dismissAll();
      router.replace('/auth/role-selection');
    } catch (error) {
      console.error('Unable to complete onboarding.', error);
      Alert.alert('Could not save your progress', 'Please try again.');
    } finally {
      setSaving(false);
    }
  }, [router, saving, setOnboardingCompleted]);

  return { completeOnboarding, saving };
}
