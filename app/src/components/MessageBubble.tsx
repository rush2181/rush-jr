import { router } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { MemoryEvent, Message } from '@/api/types';
import { colors, radius, space, type } from '@/theme/tokens';

const VERB: Record<MemoryEvent['action'], string> = { saved: 'Remembered', updated: 'Updated memory', deleted: 'Forgot' };

/** Small chip under a reply: shows exactly what RUSH JR. wrote to (or removed from) memory. */
function MemoryChip({ event }: { event: MemoryEvent }) {
  return (
    <Pressable
      onPress={() => router.push('/memory')}
      style={({ pressed }) => [styles.chip, event.action === 'deleted' && styles.chipDeleted, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
      accessibilityLabel={`${VERB[event.action]}: ${event.memory.content}. Open memory`}
    >
      <Text style={styles.chipVerb}>{VERB[event.action]}</Text>
      <Text style={styles.chipText} numberOfLines={2}>
        {event.memory.content}
      </Text>
    </Pressable>
  );
}

export const MessageBubble = memo(function MessageBubble({ message, memoryEvents }: { message: Message; memoryEvents?: MemoryEvent[] }) {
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
          {memoryEvents?.map((e, i) => <MemoryChip key={`${e.memory.id}-${i}`} event={e} />)}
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
  chip: {
    marginTop: space.sm,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: 6,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(53,215,255,0.08)',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    maxWidth: '100%',
  },
  chipDeleted: { borderColor: colors.border, backgroundColor: 'transparent' },
  chipVerb: { ...type.label, color: colors.cyan, letterSpacing: 1 },
  chipText: { ...type.caption, color: colors.text, flexShrink: 1 },
});
