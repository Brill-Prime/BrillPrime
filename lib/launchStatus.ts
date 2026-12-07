import { createContext, useContext } from 'react';

type LaunchStatus = {
  onboardingCompleted: boolean | null;
  setOnboardingCompleted: (completed: boolean) => void;
};

export const LaunchStatusContext = createContext<LaunchStatus | null>(null);

export function useLaunchStatus(): LaunchStatus {
  const launchStatus = useContext(LaunchStatusContext);
  if (!launchStatus) {
    throw new Error('useLaunchStatus must be used within LaunchStatusContext.');
  }
  return launchStatus;
}
