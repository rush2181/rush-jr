import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import type { Conversation } from '@/api/types';
import { Composer } from '@/components/Composer';
import { Wordmark } from '@/components/Header';
import { ModuleCard } from '@/components/ModuleCard';
import { Orb } from '@/components/Orb';
import { Screen } from '@/components/Screen';
import { useBackendStatus } from '@/hooks/useBackendStatus';
import { useHydrated } from '@/hooks/useHydrated';
import { colors, radius, space, type } from '@/theme/tokens';

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return 'Up late';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function Home() {
  const insets = useSafeAreaInsets();
  const hydrated = useHydrated();
  const { status } = useBackendStatus();
  const [recent, setRecent] = useState<Conversation[]>([]);

  useFocusEffect(
    useCallback(() => {
      api.conversations().then((c) => setRecent(c.slice(0, 3)), () => setRecent([]));
    }, []),
  );

  const dot =
    status.state === 'online' ? (status.health.ai_configured ? colors.ok : '#FFC35C') : status.state === 'offline' ? colors.danger : colors.textFaint;
  const statusText =
    status.state === 'online' ? (status.health.ai_configured ? 'Online' : 'AI not configured') : status.state === 'offline' ? 'Offline' : 'Connecting';

  return (
    <Screen bottomGlow>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.top}>
          <Wordmark />
          <Pressable onPress={() => router.push('/settings')} style={styles.status} accessibilityRole="button" accessibilityLabel={`System status: ${statusText}`}>
            <View style={[styles.dot, { backgroundColor: dot }]} />
            <Text style={type.caption}>{statusText}</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.hero}>
            <Orb size={120} />
            <Text style={styles.hello}>{hydrated ? greeting() : 'Hello'}</Text>
            <Text style={[type.hero, styles.center]}>How can I help{'\n'}you today?</Text>
          </View>

          <Text style={[type.label, styles.section]}>MODULES</Text>
          <View style={styles.grid}>
            <ModuleCard title="Conversation" subtitle="Talk with RUSH JR." live onPress={() => router.push('/chat')} />
            <ModuleCard title="Voice" subtitle="Speak instead of type" live={false} onPress={() => router.push('/voice')} />
            <ModuleCard title="Tasks" subtitle="Plans and to-dos" live={false} onPress={() => router.push('/tasks')} />
            <ModuleCard title="Memory" subtitle="What RUSH JR. keeps" live={false} onPress={() => router.push('/memory')} />
          </View>

          {recent.length > 0 && (
            <>
              <Text style={[type.label, styles.section]}>RECENT</Text>
              {recent.map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() => router.push({ pathname: '/chat', params: { conversationId: c.id } })}
                  style={({ pressed }) => [styles.recent, pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                >
                  <Text style={type.body} numberOfLines={1}>
                    {c.title}
                  </Text>
                  <Text style={type.caption}>{new Date(c.updated_at).toLocaleString()}</Text>
                </Pressable>
              ))}
            </>
          )}
        </ScrollView>

        <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
          <Composer onSend={(q) => router.push({ pathname: '/chat', params: { q } })} onVoice={() => router.push('/voice')} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: space.xl, height: 52 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  dot: { width: 7, height: 7, borderRadius: 4 },
  scroll: { paddingHorizontal: space.xl, paddingBottom: space.xxl },
  hero: { alignItems: 'center', marginBottom: space.xl },
  hello: { ...type.body, color: colors.textDim, marginTop: -space.md, marginBottom: space.sm },
  center: { textAlign: 'center' },
  section: { marginTop: space.lg, marginBottom: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  recent: { paddingVertical: space.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, gap: 2 },
  composer: { paddingHorizontal: space.lg, paddingTop: space.sm },
});
