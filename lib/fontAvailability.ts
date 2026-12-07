import { createContext, useContext } from 'react';

export const FontAvailabilityContext = createContext(false);
export const IconFontAvailabilityContext = createContext(false);

export function useCustomFontsAvailable(): boolean {
  return useContext(FontAvailabilityContext);
}

export function useIconFontAvailable(): boolean {
  return useContext(IconFontAvailabilityContext);
}
