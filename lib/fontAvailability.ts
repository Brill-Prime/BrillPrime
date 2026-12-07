import { createContext, useContext } from 'react';

export const FontAvailabilityContext = createContext(false);

export function useCustomFontsAvailable(): boolean {
  return useContext(FontAvailabilityContext);
}
