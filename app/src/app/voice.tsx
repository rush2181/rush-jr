import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { MemoryEvent } from '@/api/types';
import { Composer } from '@/components/Composer';
import { ErrorBanner } from '@/components/ErrorBanner';
import { Header } from '@/components/Header';
import { Toggle } from '@/components/Toggle';
import { Orb } from '@/components/Orb';
import { Screen } from '@/components/Screen';
import { useChat } from '@/hooks/useChat';
import { useSpeech } from '@/hooks/useSpeech';
import { getPref, setPref } from '@/lib/prefs';
import { colors, radius, space, type } from '@/theme/tokens';

const LANGS = [
  { code: 'de-DE', label: 'DE' },
  { code: 'en-US', label: 'EN' },
] as const;

const VERB: Record<MemoryEvent['action'], string> = { saved: 'Remembered', updated: 'Updated', deleted: 'Forgot' };

export default function Voice() {
  const insets = useSafeAreaInsets();
  const [lang, setLang] = useState<string>('de-DE');
  const [speakReplies, setSpeakReplies] = useState(true);
  const [heard, setHeard] = useState('');
  const [reply, setReply] = useState('');
  const [events, setEvents] = useState<MemoryEvent[]>([]);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const chat = useChat(null);
  const speech = useSpeech(lang);
  const thinking = chat.status === 'sending';

  useEffect(() => {
    setLang(getPref('voice.lang', 'de-DE'));
    setSpeakReplies(getPref('voice.speak', 'true') === 'true');
  }, []);

  const ask = async (text: string) => {
    setHeard(text);
    setReply('');
    setEvents([]);
    const res = await chat.send(text);
    if (!res) return;
    setReply(res.reply.content);
    setEvents(res.memory_events ?? []);
    if (speakReplies) await speech.speak(res.reply.content);
  };

  const onOrb = async () => {
    setVoiceError(null);
    if (speech.speaking) return speech.stopSpeaking();
    if (speech.listening) return speech.stopListening();
    if (thinking) return;
    if (!speech.recognitionSupported) {
      setVoiceError("This browser can't listen directly. Tap the text field below and use the keyboard's mic to dictate.");
      return;
    }
    if (speakReplies) speech.unlockAudio();
    const result = await speech.listen();
    if ('error' in result) setVoiceError(result.error);
    else await ask(result.transcript);
  };

  const onType = (text: string) => {
    setVoiceError(null);
    if (speakReplies) speech.unlockAudio();
    void ask(text.trim());
  };

  const status = speech.listening
    ? 'Listening… tap to finish'
    : thinking
      ? 'Thinking…'
      : speech.speaking
        ? 'Speaking… tap to stop'
        : speech.recognitionSupported
          ? 'Tap the orb and speak'
          : 'Type or dictate below';

  const chooseLang = (code: string) => {
    setLang(code);
    setPref('voice.lang', code);
  };

  return (
    <Screen bottomGlow>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Header
          title="Voice"
          right={
            <View style={styles.langs}>
              {LANGS.map((l) => (
                <Pressable
                  key={l.code}
                  onPress={() => chooseLang(l.code)}
                  style={[styles.lang, lang === l.code && styles.langOn]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: lang === l.code }}
                  accessibilityLabel={`Language ${l.label}`}
                >
                  <Text style={[styles.langText, lang === l.code && { color: colors.cyan }]}>{l.label}</Text>
                </Pressable>
              ))}
            </View>
          }
        />
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Pressable onPress={onOrb} accessibilityRole="button" accessibilityLabel={status} style={styles.orb}>
            <Orb size={150} active={speech.listening || thinking || speech.speaking} />
          </Pressable>
          <Text style={[styles.status, speech.listening && { color: colors.cyan }]} accessibilityLiveRegion="polite">
            {status}
          </Text>

          {(speech.interim || heard) && (
            <Text style={styles.heard} accessibilityLabel={`You said: ${speech.interim || heard}`}>
              “{speech.interim || heard}”
            </Text>
          )}
          {!!reply && (
            <View style={styles.reply}>
              <Text style={styles.replyLabel}>RUSH JR.</Text>
              <Text style={type.body} selectable>
                {reply}
              </Text>
              {events.map((e, i) => (
                <Text key={`${e.memory.id}-${i}`} style={styles.event}>
                  {VERB[e.action]}: {e.memory.content}
                </Text>
              ))}
            </View>
          )}

          {voiceError && <ErrorBanner message={voiceError} onDismiss={() => setVoiceError(null)} />}
          {chat.error && <ErrorBanner message={chat.error.message} onRetry={chat.error.retryable ? chat.retry : undefined} onDismiss={chat.dismissError} />}

          <View style={styles.options}>
            <Text style={type.caption}>Read replies aloud</Text>
            <Toggle
              value={speakReplies}
              onValueChange={(v) => {
                setSpeakReplies(v);
                setPref('voice.speak', String(v));
                if (!v) speech.stopSpeaking();
              }}
              disabled={!speech.synthesisSupported}
                accessibilityLabel="Read replies aloud"
            />
          </View>
          {chat.conversationId && (
            <Pressable onPress={() => router.push({ pathname: '/chat', params: { conversationId: chat.conversationId! } })} accessibilityRole="button">
              <Text style={styles.link}>Open this conversation as text</Text>
            </Pressable>
          )}
        </ScrollView>
        <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
          <Composer onSend={onType} disabled={thinking} placeholder="Type or dictate…" />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: 'center', paddingHorizontal: space.xl, paddingBottom: space.xxl, gap: space.md },
  orb: { marginTop: space.lg, borderRadius: 200 },
  status: { ...type.body, color: colors.textDim, marginTop: -space.lg },
  heard: { ...type.title, fontSize: 19, textAlign: 'center', color: colors.text, opacity: 0.9 },
  reply: { alignSelf: 'stretch', paddingLeft: space.md, borderLeftWidth: 2, borderLeftColor: colors.cyan, gap: space.xs },
  replyLabel: { ...type.label, color: colors.cyan },
  event: { ...type.caption, color: colors.cyanSoft },
  options: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: space.md },
  link: { ...type.caption, color: colors.cyan, fontWeight: '600' },
  langs: { flexDirection: 'row', gap: 4 },
  lang: { paddingVertical: 3, paddingHorizontal: 7, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  langOn: { borderColor: colors.cyan },
  langText: { ...type.label, color: colors.textDim, letterSpacing: 1 },
  composer: { paddingHorizontal: space.lg, paddingTop: space.sm },
});
