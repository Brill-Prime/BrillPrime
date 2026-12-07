import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandText } from '../../components/BrandText';
import { colors, spacing, typography } from '../../constants/theme';

export default function AppEntryScreen() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <BrandText weight="bold" style={styles.title}>
          BrillPrime Coming soon!...
        </BrandText>
      </View>
      {/* TODO: Replace this placeholder after onboarding scope is approved. */}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  title: {
    color: colors.primary,
    fontSize: typography.fontSize.title,
    lineHeight: typography.lineHeight.title,
  },
});
