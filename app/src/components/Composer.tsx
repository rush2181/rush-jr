import { useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { colors, radius, space } from '@/theme/tokens';
import { ArrowUpIcon, WaveformIcon } from './Icons';

interface Props {
  onSend: (text: string) => void;
  onVoice?: () => void;
  disabled?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  maxLength?: number;
}

/** The glass "Ask anything…" pill. Shows send when there's text, voice otherwise. */
export function Composer({ onSend, onVoice, disabled = false, placeholder = 'Ask anything…', autoFocus, maxLength = 8000 }: Props) {
  const [text, setText] = useState('');
  const canSend = text.trim().length > 0 && !disabled;

  const submit = () => {
    if (!canSend) return;
    onSend(text);
    setText('');
  };

  return (
    <View style={styles.pill}>
      <TextInput
        style={styles.input}
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        placeholderTextColor="rgba(220,235,255,0.65)"
        selectionColor={colors.cyan}
        multiline
        maxLength={maxLength}
        autoFocus={autoFocus}
        editable={!disabled}
        submitBehavior="submit"
        onSubmitEditing={submit}
        onKeyPress={(e) => {
          // Web: Enter sends, Shift+Enter makes a new line (multiline inputs ignore submitBehavior there).
          const ne = e.nativeEvent as { key: string; shiftKey?: boolean; isComposing?: boolean };
          if (Platform.OS === 'web' && ne.key === 'Enter' && !ne.shiftKey && !ne.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
        returnKeyType="send"
        accessibilityLabel="Message RUSH JR."
      />
      {text.trim().length > 0 ? (
        <Pressable
          onPress={submit}
          disabled={!canSend}
          style={({ pressed }) => [styles.send, !canSend && styles.sendDisabled, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Send"
          hitSlop={8}
        >
          <ArrowUpIcon />
        </Pressable>
      ) : (
        <Pressable onPress={onVoice} style={({ pressed }) => [styles.voice, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="Voice mode" hitSlop={8}>
          <WaveformIcon />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 58,
    paddingLeft: space.xl,
    paddingRight: space.sm,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(120,175,255,0.22)',
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  input: {
    // Web: no browser focus ring; the glass pill itself is the focus affordance.
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
    flex: 1,
    color: colors.text,
    fontSize: 16,
    lineHeight: 21,
    maxHeight: 120,
    paddingTop: 8,
    paddingBottom: 8,
    textAlignVertical: 'center',
  },
  send: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.cyan,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: space.sm,
  },
  sendDisabled: { opacity: 0.4 },
  voice: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginLeft: space.sm },
  pressed: { opacity: 0.7 },
});
