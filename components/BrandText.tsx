import { Text, type TextProps } from 'react-native';

import { useCustomFontsAvailable } from '../lib/fontAvailability';
import { typography, type FontWeight } from '../constants/theme';

type BrandTextProps = TextProps & {
  weight?: FontWeight;
};

export function BrandText({ weight = 'regular', style, ...props }: BrandTextProps) {
  const customFontsAvailable = useCustomFontsAvailable();

  return (
    <Text
      {...props}
      style={[
        { fontFamily: customFontsAvailable ? typography.fontFamily[weight] : undefined },
        style,
      ]}
    />
  );
}
