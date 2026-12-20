import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type } from '@/theme/tokens';
import { Header } from './Header';
import { Orb } from './Orb';
import { Screen } from './Screen';

interface Props {
  title: string;
  description: string;
  planned: string[];
}

/**
 * Honest placeholder for modules that are not built yet.
 * It states what is planned; it never pretends the feature works.
 */
export function PlannedFeature({ title, description, planned }: Props) {
  return (
    <Screen>
      <Header title={title} />
      <View style={styles.body}>
        <Orb size={70} />
        <Text style={[type.title, styles.center]}>{title} isn't available yet</Text>
        <Text style={[type.caption, styles.center]}>{description}</Text>
        <View style={styles.list}>
          <Text style={type.label}>PLANNED</Text>
          {planned.map((p) => (
            <Text key={p} style={styles.item}>
              <Text style={{ color: colors.cyan }}>• </Text>
              {p}
            </Text>
          ))}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, alignItems: 'center', paddingHorizontal: space.xl, gap: space.md },
  center: { textAlign: 'center' },
  list: {
    alignSelf: 'stretch',
    marginTop: space.lg,
    padding: space.lg,
    gap: space.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  item: { ...type.body, fontSize: 15, color: colors.textDim },
});
