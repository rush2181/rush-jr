import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type } from '@/theme/tokens';

interface Props {
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
}

export function ErrorBanner({ message, onRetry, onDismiss }: Props) {
  return (
    <View style={styles.box} accessibilityRole="alert">
      <Text style={styles.text}>{message}</Text>
      <View style={styles.actions}>
        {onRetry && (
          <Pressable onPress={onRetry} hitSlop={8} accessibilityRole="button">
            <Text style={styles.action}>Try again</Text>
          </Pressable>
        )}
        {onDismiss && (
          <Pressable onPress={onDismiss} hitSlop={8} accessibilityRole="button">
            <Text style={[styles.action, styles.dim]}>Dismiss</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    marginHorizontal: space.lg,
    marginVertical: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,107,122,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,107,122,0.35)',
  },
  text: { ...type.caption, color: colors.text },
  actions: { flexDirection: 'row', gap: space.lg, marginTop: space.sm },
  action: { ...type.caption, color: colors.danger, fontWeight: '600' },
  dim: { color: colors.textDim },
});
