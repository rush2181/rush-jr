import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ApiError, api } from '@/api/client';
import type { Conversation, Memory, MemoryCategory } from '@/api/types';
import { ErrorBanner } from '@/components/ErrorBanner';
import { Header } from '@/components/Header';
import { Toggle } from '@/components/Toggle';
import { Screen } from '@/components/Screen';
import { confirmAction } from '@/lib/confirm';
import { colors, radius, space, type } from '@/theme/tokens';

const CATEGORIES: MemoryCategory[] = ['person', 'preference', 'fact', 'goal', 'routine', 'other'];
const MAX_CHARS = 500;

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

function CategoryPicker({ value, onChange }: { value: MemoryCategory; onChange: (c: MemoryCategory) => void }) {
  return (
    <View style={styles.chips} accessibilityRole="radiogroup">
      {CATEGORIES.map((c) => (
        <Pressable
          key={c}
          onPress={() => onChange(c)}
          style={[styles.chip, value === c && styles.chipOn]}
          accessibilityRole="radio"
          accessibilityState={{ selected: value === c }}
        >
          <Text style={[styles.chipText, value === c && { color: colors.cyan }]}>{c}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function MemoryRow({ item, onSaved, onDeleted, onError }: { item: Memory; onSaved: (m: Memory) => void; onDeleted: (id: string) => void; onError: (msg: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(item.content);
  const [category, setCategory] = useState<MemoryCategory>(item.category);

  const save = () =>
    api.updateMemory(item.id, { content: text.trim(), category }).then(
      (m) => {
        onSaved(m);
        setEditing(false);
      },
      (e) => onError(message(e, 'Could not update memory.')),
    );

  const remove = async () => {
    if (!(await confirmAction('Forget this?', `RUSH JR. will no longer remember: "${item.content}"`, 'Forget'))) return;
    api.deleteMemory(item.id).then(
      () => onDeleted(item.id),
      (e) => onError(message(e, 'Could not delete memory.')),
    );
  };

  if (editing) {
    return (
      <View style={[styles.memory, { gap: space.sm }]}>
        <TextInput style={styles.input} value={text} onChangeText={setText} maxLength={MAX_CHARS} multiline accessibilityLabel="Edit memory" />
        <CategoryPicker value={category} onChange={setCategory} />
        <View style={styles.actions}>
          <Pressable onPress={save} disabled={!text.trim()} accessibilityRole="button">
            <Text style={styles.link}>Save</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setText(item.content);
              setCategory(item.category);
              setEditing(false);
            }}
            accessibilityRole="button"
          >
            <Text style={[styles.link, { color: colors.textDim }]}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.memory}>
      <Text style={styles.meta}>
        {item.category.toUpperCase()} · {item.source === 'chat' ? 'from chat' : 'added by you'} · {new Date(item.updated_at).toLocaleDateString()}
      </Text>
      <Text style={type.body} selectable>
        {item.content}
      </Text>
      <View style={styles.actions}>
        <Pressable onPress={() => setEditing(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Edit ${item.content}`}>
          <Text style={styles.link}>Edit</Text>
        </Pressable>
        <Pressable onPress={remove} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Forget ${item.content}`}>
          <Text style={[styles.link, { color: colors.danger }]}>Forget</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Everything RUSH JR. keeps about the user: long-term memories and conversation history. All of it is visible, editable and deletable. */
export default function MemoryScreen() {
  const [memories, setMemories] = useState<Memory[] | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [category, setCategory] = useState<MemoryCategory>('fact');

  const load = useCallback(() => {
    setError(null);
    api.memories().then(
      (r) => {
        setMemories(r.items);
        setEnabled(r.enabled);
      },
      (e) => {
        setMemories([]);
        setError(message(e, 'Could not load memory.'));
      },
    );
    api.conversations().then(setConversations, () => setConversations([]));
  }, []);

  useEffect(load, [load]);

  const toggle = (on: boolean) => {
    setEnabled(on);
    api.setMemoryEnabled(on).catch((e) => {
      setEnabled(!on);
      setError(message(e, 'Could not change the setting.'));
    });
  };

  const add = () =>
    api.addMemory(draft.trim(), category).then(
      (m) => {
        setMemories((xs) => [m, ...(xs ?? [])]);
        setDraft('');
      },
      (e) => setError(message(e, 'Could not save memory.')),
    );

  const deleteAll = async () => {
    if (!(await confirmAction('Forget everything?', 'All long-term memories will be permanently deleted from the server. Conversations stay.', 'Forget all'))) return;
    api.deleteAllMemories().then(
      () => setMemories([]),
      (e) => setError(message(e, 'Could not delete memories.')),
    );
  };

  const deleteConversation = async (c: Conversation) => {
    if (!(await confirmAction('Delete conversation?', `"${c.title}" will be permanently deleted from the server.`))) return;
    api.deleteConversation(c.id).then(
      () => setConversations((xs) => xs?.filter((x) => x.id !== c.id) ?? null),
      (e) => setError(message(e, 'Delete failed.')),
    );
  };

  return (
    <Screen>
      <Header title="Memory" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {error && <ErrorBanner message={error} onRetry={load} />}

        <View style={[styles.card, styles.toggleRow]}>
          <View style={{ flex: 1, gap: space.xs }}>
            <Text style={type.body}>Long-term memory</Text>
            <Text style={type.caption}>
              {enabled
                ? 'Say "remember that…" and RUSH JR. writes it down here. It never stores passwords, PINs or bank details.'
                : 'Off. RUSH JR. neither saves nor uses memories. Nothing is deleted.'}
            </Text>
          </View>
          <Toggle
            value={enabled}
            onValueChange={toggle}
            accessibilityLabel="Long-term memory"
          />
        </View>

        <Text style={type.label}>ADD A MEMORY</Text>
        <View style={[styles.card, { gap: space.sm }]}>
          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={setDraft}
            placeholder="e.g. My sister's birthday is 12 March"
            placeholderTextColor={colors.textFaint}
            maxLength={MAX_CHARS}
            multiline
            accessibilityLabel="New memory"
          />
          <CategoryPicker value={category} onChange={setCategory} />
          <Pressable onPress={add} disabled={!draft.trim()} style={[styles.button, !draft.trim() && { opacity: 0.4 }]} accessibilityRole="button">
            <Text style={styles.link}>Remember this</Text>
          </Pressable>
        </View>

        <View style={styles.sectionRow}>
          <Text style={type.label}>WHAT RUSH JR. REMEMBERS{memories ? ` · ${memories.length}` : ''}</Text>
          {!!memories?.length && (
            <Pressable onPress={deleteAll} hitSlop={8} accessibilityRole="button">
              <Text style={[styles.link, { color: colors.danger, fontSize: 13 }]}>Forget all</Text>
            </Pressable>
          )}
        </View>
        {memories === null && <ActivityIndicator color={colors.cyan} />}
        {memories?.length === 0 && !error && <Text style={type.caption}>Nothing yet. Try: "Remember that I like my coffee black."</Text>}
        {memories?.map((m) => (
          <MemoryRow
            key={m.id}
            item={m}
            onSaved={(u) => setMemories((xs) => xs?.map((x) => (x.id === u.id ? u : x)) ?? null)}
            onDeleted={(id) => setMemories((xs) => xs?.filter((x) => x.id !== id) ?? null)}
            onError={setError}
          />
        ))}

        <Text style={[type.label, { marginTop: space.xl }]}>CONVERSATION HISTORY</Text>
        {conversations?.length === 0 && <Text style={type.caption}>No stored conversations.</Text>}
        {conversations?.map((c) => (
          <View key={c.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={type.body} numberOfLines={1}>
                {c.title}
              </Text>
              <Text style={type.caption}>{new Date(c.updated_at).toLocaleString()}</Text>
            </View>
            <Pressable onPress={() => deleteConversation(c)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Delete ${c.title}`}>
              <Text style={[styles.link, { color: colors.danger, fontSize: 13 }]}>Delete</Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.xl, gap: space.md, paddingBottom: space.xxl * 2 },
  card: { padding: space.lg, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: space.lg },
  input: {
    color: colors.text,
    fontSize: 15,
    minHeight: 44,
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 2,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  chip: { paddingVertical: 4, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  chipOn: { borderColor: colors.cyan, backgroundColor: 'rgba(53,215,255,0.08)' },
  chipText: { ...type.caption, fontSize: 12 },
  button: { alignSelf: 'flex-start', paddingVertical: space.sm, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong },
  memory: { padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, gap: 4 },
  meta: { ...type.label, fontSize: 10 },
  actions: { flexDirection: 'row', gap: space.lg, marginTop: space.xs },
  link: { ...type.body, color: colors.cyan, fontWeight: '600', fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
});
