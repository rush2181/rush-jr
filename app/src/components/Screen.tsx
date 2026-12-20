import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/theme/tokens';

interface Props {
  children: ReactNode;
  /** Blue glow rising from the bottom edge (home + chat). */
  bottomGlow?: boolean;
  padTop?: boolean;
}

export function Screen({ children, bottomGlow = false, padTop = true }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.root}>
      <LinearGradient colors={[colors.bg, colors.bgDeep]} style={StyleSheet.absoluteFill} />
      {bottomGlow && (
        <LinearGradient
          pointerEvents="none"
          colors={['transparent', 'rgba(7,20,51,0.9)', 'rgba(20,102,224,0.55)', 'rgba(110,180,255,0.45)']}
          locations={[0, 0.45, 0.85, 1]}
          style={styles.glow}
        />
      )}
      <View style={[styles.content, { paddingTop: padTop ? insets.top : 0 }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgDeep },
  glow: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '42%' },
  content: { flex: 1 },
});
