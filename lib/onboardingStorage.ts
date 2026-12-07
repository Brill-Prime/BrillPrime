import AsyncStorage from '@react-native-async-storage/async-storage';

const ONBOARDING_COMPLETED_KEY = 'onboardingCompleted';

export async function getOnboardingCompleted(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(ONBOARDING_COMPLETED_KEY)) === 'true';
  } catch (error) {
    console.warn('Unable to read onboarding status; showing onboarding.', error);
    return false;
  }
}

export async function saveOnboardingCompleted(): Promise<boolean> {
  try {
    await AsyncStorage.setItem(ONBOARDING_COMPLETED_KEY, 'true');
    return true;
  } catch (error) {
    console.warn('Unable to save onboarding status.', error);
    return false;
  }
}
