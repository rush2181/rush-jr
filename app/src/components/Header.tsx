import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, space, type } from '@/theme/tokens';
import { ChevronLeftIcon } from './Icons';

interface Props {
  title?: string;
  back?: boolean;
  right?: ReactNode;
}

export function Wordmark({ small = false }: { small?: boolean }) {
  return (
    <Text style={[styles.wordmark, small && styles.wordmarkSmall]} accessibilityRole="header">
      RUSH JR<Text style={{ color: colors.cyan }}>.</Text>
    </Text>
  );
}

export function Header({ title, back = true, right }: Props) {
  return (
    <View style={styles.bar}>
      <View style={styles.side}>
        {back && (
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <ChevronLeftIcon />
          </Pressable>
        )}
      </View>
      {title ? <Text style={styles.title}>{title}</Text> : <Wordmark small />}
      <View style={[styles.side, styles.right]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, height: 52 },
  side: { width: 72 },
  right: { alignItems: 'flex-end' },
  title: { ...type.body, fontWeight: '600', letterSpacing: 0.3 },
  wordmark: { color: colors.text, fontSize: 18, fontWeight: '700', letterSpacing: 4 },
  wordmarkSmall: { fontSize: 15, letterSpacing: 3.5 },
});
