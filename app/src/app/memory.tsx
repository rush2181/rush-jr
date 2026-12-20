import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiError, api } from '@/api/client';
import type { Conversation } from '@/api/types';
import { ErrorBanner } from '@/components/ErrorBanner';
import { Header } from '@/components/Header';
import { Screen } from '@/components/Screen';
import { colors, radius, space, type } from '@/theme/tokens';

/**
 * Phase 1: the only thing RUSH JR. stores is conversation history.
 * This screen shows it and lets the user delete it. Long-term memory is Phase 2.
 */
export default function Memory() {
  const [items, setItems] = useState<Conversation[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.conversations().then(setItems, (e) => {
      setItems([]);
      setError(e instanceof ApiError ? e.message : 'Could not load history.');
    });
  }, []);

  useEffect(load, [load]);

  const remove = (c: Conversation) =>
    Alert.alert('Delete conversation?', `"${c.title}" will be permanently deleted from the server.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          api.deleteConversation(c.id).then(
            () => setItems((xs) => xs?.filter((x) => x.id !== c.id) ?? null),
            (e) => setError(e instanceof ApiError ? e.message : 'Delete failed.'),
          ),
      },
    ]);

  return (
    <Screen>
      <Header title="Memory" />
      <FlatList
        data={items ?? []}
        keyExtractor={(c) => c.id}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={{ gap: space.md, marginBottom: space.lg }}>
            <View style={styles.card}>
              <Text style={type.label}>LONG-TERM MEMORY · PHASE 2</Text>
              <Text style={type.caption}>
                RUSH JR. does not remember facts about you across conversations yet. When it does, you'll see, edit and delete every memory here, and
                sensitive information will only be stored with your explicit permission.
              </Text>
            </View>
            <Text style={type.label}>CONVERSATION HISTORY</Text>
            {error && <ErrorBanner message={error} onRetry={load} />}
            {items === null && <ActivityIndicator color={colors.cyan} />}
            {items?.length === 0 && !error && <Text style={type.caption}>No stored conversations.</Text>}
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={type.body} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={type.caption}>{new Date(item.updated_at).toLocaleString()}</Text>
            </View>
            <Pressable onPress={() => remove(item)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Delete ${item.title}`}>
              <Text style={styles.delete}>Delete</Text>
            </Pressable>
          </View>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.xl },
  card: { padding: space.lg, gap: space.sm, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  delete: { ...type.caption, color: colors.danger, fontWeight: '600' },
});
