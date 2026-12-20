import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { colors } from '@/theme/tokens';

interface Props {
  size?: number;
  /** Faster motion while RUSH JR. is working. */
  active?: boolean;
}

/** The RUSH JR. core: a glowing sphere with a slowly turning inner swirl. */
export function Orb({ size = 140, active = false }: Props) {
  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: active ? 2600 : 9000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: active ? 700 : 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: active ? 700 : 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    spin.setValue(0);
    spinLoop.start();
    pulseLoop.start();
    return () => {
      spinLoop.stop();
      pulseLoop.stop();
    };
  }, [active, spin, pulse]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const rotateBack = spin.interpolate({ inputRange: [0, 1], outputRange: ['360deg', '0deg'] });
  const haloScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.08] });
  const haloOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.7] });
  const r = size / 2;

  return (
    <View style={{ width: size * 1.8, height: size * 1.8, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="RUSH JR. orb">
      <Animated.View
        style={[
          styles.abs,
          { width: size * 1.75, height: size * 1.75, borderRadius: size, backgroundColor: 'rgba(20,102,224,0.10)', opacity: haloOpacity, transform: [{ scale: haloScale }] },
        ]}
      />
      <Animated.View
        style={[styles.abs, { width: size * 1.35, height: size * 1.35, borderRadius: size, backgroundColor: 'rgba(53,215,255,0.10)', transform: [{ scale: haloScale }] }]}
      />
      <View style={[styles.core, { width: size, height: size, borderRadius: r, shadowRadius: size / 3 }]}>
        <LinearGradient
          colors={['#02081C', '#06205E', colors.blue, colors.cyan]}
          locations={[0, 0.45, 0.8, 1]}
          start={{ x: 0.2, y: 0.1 }}
          end={{ x: 0.9, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: r }]}
        />
        <LinearGradient
          colors={['transparent', 'rgba(53,215,255,0.35)']}
          start={{ x: 0.3, y: 0.3 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: r }]}
        />
        <Animated.View
          style={[styles.abs, { width: size * 1.1, height: size * 0.34, borderRadius: size, borderWidth: 1.5, borderColor: colors.cyanSoft, opacity: 0.75, transform: [{ rotate }, { translateY: size * 0.12 }] }]}
        />
        <Animated.View
          style={[styles.abs, { width: size * 0.9, height: size * 0.22, borderRadius: size, borderWidth: 1, borderColor: colors.ice, opacity: 0.45, transform: [{ rotate: rotateBack }, { translateY: -size * 0.08 }] }]}
        />
        <View style={[styles.abs, { width: size * 0.3, height: size * 0.14, borderRadius: size, backgroundColor: 'rgba(255,255,255,0.16)', top: size * 0.14, left: size * 0.2, transform: [{ rotate: '-25deg' }] }]} />
        <View style={[StyleSheet.absoluteFill, { borderRadius: r, borderWidth: 1.5, borderColor: 'rgba(143,233,255,0.55)' }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  core: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.cyan,
    shadowOpacity: 0.9,
    shadowOffset: { width: 0, height: 0 },
  },
});
