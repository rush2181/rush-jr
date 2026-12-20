import { Switch, type SwitchProps } from 'react-native';

import { colors } from '@/theme/tokens';

/** App-styled switch. On web, react-native-web otherwise paints the "on" thumb teal. */
export function Toggle(props: Omit<SwitchProps, 'trackColor' | 'thumbColor'>) {
  const webOnly = { activeThumbColor: colors.text, activeTrackColor: colors.blue } as object;
  return <Switch {...props} {...webOnly} trackColor={{ true: colors.blue, false: 'rgba(255,255,255,0.16)' }} thumbColor={colors.text} />;
}
