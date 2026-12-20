import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Message } from '@/api/types';
import { Composer } from '@/components/Composer';
import { ErrorBanner } from '@/components/ErrorBanner';
import { Header } from '@/components/Header';
import { MessageBubble } from '@/components/MessageBubble';
import { Orb } from '@/components/Orb';
import { Screen } from '@/components/Screen';
import { TypingIndicator } from '@/components/TypingIndicator';
import { useChat } from '@/hooks/useChat';
import { colors, space, type } from '@/theme/tokens';

type Params = { conversationId?: string; q?: string; fresh?: string };

export default function Chat() {
  const params = useLocalSearchParams<Params>();
  // Remount on "New" so the conversation state starts clean.
  return <ChatView key={params.conversationId ?? params.fresh ?? 'chat'} params={params} />;
}

function ChatView({ params }: { params: Params }) {
  const insets = useSafeAreaInsets();
  const chat = useChat(params.conversationId ?? null);
  const listRef = useRef<FlatList<Message>>(null);
  const sentInitial = useRef(false);

  // A question typed on the home screen arrives as ?q=… and is sent once.
  useEffect(() => {
    if (params.q && !sentInitial.current) {
      sentInitial.current = true;
      void chat.send(params.q);
    }
  }, [params.q, chat.send]);

  const sending = chat.status === 'sending';
  const empty = chat.messages.length === 0 && chat.status === 'idle' && !chat.error;

  return (
    <Screen bottomGlow>
      <Header
        right={
          chat.conversationId ? (
            <Pressable onPress={() => router.replace({ pathname: '/chat', params: { fresh: String(Date.now()) } })} hitSlop={10} accessibilityRole="button" accessibilityLabel="New conversation">
              <Text style={styles.newBtn}>New</Text>
            </Pressable>
          ) : null
        }
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {chat.status === 'loading-history' ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.cyan} />
          </View>
        ) : empty ? (
          <View style={styles.center}>
            <Orb size={80} />
            <Text style={[type.title, { textAlign: 'center' }]}>What's on your mind?</Text>
            <Text style={[type.caption, { textAlign: 'center' }]}>Ask a question, think out loud, or plan something.</Text>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={chat.messages}
            keyExtractor={(m) => m.id}
            extraData={chat.memoryEvents}
            renderItem={({ item }) => <MessageBubble message={item} memoryEvents={chat.memoryEvents[item.id]} />}
            contentContainerStyle={styles.list}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
            keyboardDismissMode="interactive"
            ListFooterComponent={
              <>
                {sending && <TypingIndicator />}
                {chat.error && (
                  <ErrorBanner
                    message={chat.error.message}
                    onRetry={chat.failedText && chat.error.retryable ? chat.retry : undefined}
                    onDismiss={chat.dismissError}
                  />
                )}
              </>
            }
          />
        )}
        <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
          <Composer onSend={chat.send} onVoice={() => router.push('/voice')} disabled={sending} autoFocus={!params.q && !params.conversationId} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, paddingHorizontal: space.xl },
  list: { paddingVertical: space.md },
  composer: { paddingHorizontal: space.lg, paddingTop: space.sm },
  newBtn: { ...type.body, color: colors.cyan, fontWeight: '600' },
});
