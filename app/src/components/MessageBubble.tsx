import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Message } from '@/api/types';
import { colors, radius, space, type } from '@/theme/tokens';

export const MessageBubble = memo(function MessageBubble({ message }: { message: Message }) {
  const mine = message.role === 'user';
  return (
    <View style={[styles.row, mine ? styles.rowMine : styles.rowTheirs]}>
      {mine ? (
        <View style={styles.userBubble}>
          <Text style={styles.text} selectable>
            {message.content}
          </Text>
        </View>
      ) : (
        <View style={styles.assistant}>
          <Text style={styles.label}>RUSH JR.</Text>
          <Text style={styles.text} selectable>
            {message.content}
          </Text>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { marginVertical: space.sm, paddingHorizontal: space.lg },
  rowMine: { alignItems: 'flex-end' },
  rowTheirs: { alignItems: 'flex-start' },
  userBubble: {
    maxWidth: '85%',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.lg,
    borderBottomRightRadius: 6,
    backgroundColor: colors.surfaceStrong,
    borderWidth: 1,
    borderColor: colors.border,
  },
  assistant: {
    maxWidth: '92%',
    paddingLeft: space.md,
    borderLeftWidth: 2,
    borderLeftColor: colors.cyan,
  },
  label: { ...type.label, color: colors.cyan, marginBottom: space.xs },
  text: { ...type.body },
});
