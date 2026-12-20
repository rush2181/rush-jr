/** RUSH JR. design tokens. Every screen pulls colors/spacing from here. */
export const colors = {
  bg: '#03060F',
  bgDeep: '#000000',
  navy: '#071433',
  navyMid: '#0B2A6B',
  blue: '#1466E0',
  cyan: '#35D7FF',
  cyanSoft: '#8FE9FF',
  ice: '#BFE6FF',
  text: '#F2F7FF',
  textDim: '#9AA8C2',
  textFaint: '#5C6A85',
  surface: 'rgba(20, 40, 80, 0.35)',
  surfaceStrong: 'rgba(24, 52, 110, 0.55)',
  border: 'rgba(120, 190, 255, 0.18)',
  borderStrong: 'rgba(140, 220, 255, 0.45)',
  danger: '#FF6B7A',
  ok: '#4CE0A0',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 16, lg: 22, pill: 999 } as const;

export const type = {
  hero: { fontSize: 34, lineHeight: 40, fontWeight: '600', letterSpacing: -0.8, color: colors.text },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '600', letterSpacing: -0.4, color: colors.text },
  body: { fontSize: 16, lineHeight: 23, fontWeight: '400', color: colors.text },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400', color: colors.textDim },
  label: { fontSize: 11, lineHeight: 14, fontWeight: '600', letterSpacing: 1.6, color: colors.textFaint },
} as const;
