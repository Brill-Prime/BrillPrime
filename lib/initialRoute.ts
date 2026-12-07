export type InitialRoute = '/onboarding/screen1' | '/app-entry';

export function getInitialRoute(onboardingCompleted: boolean | null): InitialRoute {
  return onboardingCompleted === true ? '/app-entry' : '/onboarding/screen1';
}
