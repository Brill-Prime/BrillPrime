export const colors = {
  background: '#FFFFFF',
  surface: '#F3F8FB',
  primary: '#0B1E58',
  secondary: '#4B89B4',
  accent: '#32BCE8',
  text: '#152033',
  mutedText: '#536273',
  inactive: '#D5E1E9',
  white: '#FFFFFF',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const typography = {
  fontFamily: {
    regular: 'Brand-Regular',
    medium: 'Brand-Medium',
    semiBold: 'Brand-SemiBold',
    bold: 'Brand-Bold',
  },
  fontSize: {
    body: 16,
    caption: 14,
    heading: 28,
    title: 32,
  },
  lineHeight: {
    body: 24,
    heading: 36,
    title: 40,
  },
} as const;

export type FontWeight = keyof typeof typography.fontFamily;
