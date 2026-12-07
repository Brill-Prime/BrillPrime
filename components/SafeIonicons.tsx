import type { ComponentProps } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useIconFontAvailable } from '../lib/fontAvailability';

type SafeIoniconsProps = ComponentProps<typeof Ionicons>;

export default function SafeIonicons(props: SafeIoniconsProps) {
  const fontAvailable = useIconFontAvailable();
  return fontAvailable ? <Ionicons {...props} /> : null;
}
