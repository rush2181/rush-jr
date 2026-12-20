import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/tokens';

/** Minimal hand-drawn icons, to avoid an icon-font dependency in Phase 1. */
export function WaveformIcon({ color = colors.text, height = 20 }: { color?: string; height?: number }) {
  const bars = [0.35, 0.7, 1, 0.55, 0.85, 0.4];
  return (
    <View style={[styles.wave, { height }]}>
      {bars.map((h, i) => (
        <View key={i} style={{ width: 2, height: height * h, borderRadius: 1, backgroundColor: color }} />
      ))}
    </View>
  );
}

export function ArrowUpIcon({ color = colors.bg }: { color?: string }) {
  return <Text style={[styles.glyph, { color }]}>↑</Text>;
}

export function ChevronLeftIcon({ color = colors.text }: { color?: string }) {
  return <Text style={[styles.chevron, { color }]}>‹</Text>;
}

const styles = StyleSheet.create({
  wave: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  glyph: { fontSize: 18, fontWeight: '700', lineHeight: 20 },
  chevron: { fontSize: 34, lineHeight: 34, fontWeight: '300', marginTop: -4 },
});
