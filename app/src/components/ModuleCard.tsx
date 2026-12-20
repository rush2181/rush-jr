import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type } from '@/theme/tokens';

interface Props {
  title: string;
  subtitle: string;
  live: boolean;
  onPress: () => void;
}

export function ModuleCard({ title, subtitle, live, onPress }: Props) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { opacity: 0.75 }]} accessibilityRole="button">
      <View style={[styles.tag, live ? styles.tagLive : styles.tagSoon]}>
        <Text style={[styles.tagText, { color: live ? colors.ok : colors.textDim }]}>{live ? 'LIVE' : 'SOON'}</Text>
      </View>
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      <Text style={type.caption} numberOfLines={2}>
        {subtitle}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexBasis: '47%',
    flexGrow: 1,
    padding: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 6,
  },
  title: { ...type.body, fontWeight: '600' },
  tag: { alignSelf: 'flex-start', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, borderWidth: 1 },
  tagLive: { borderColor: 'rgba(76,224,160,0.4)' },
  tagSoon: { borderColor: colors.border },
  tagText: { fontSize: 9, fontWeight: '700', letterSpacing: 1.2 },
});
