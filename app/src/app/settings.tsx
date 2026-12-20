import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Header } from '@/components/Header';
import { Screen } from '@/components/Screen';
import { canPersistConnection, getConnection, saveConnection } from '@/config';
import { useBackendStatus } from '@/hooks/useBackendStatus';
import { colors, radius, space, type } from '@/theme/tokens';

function Row({ label, value, tone }: { label: string; value: string; tone?: 'ok' | 'bad' }) {
  return (
    <View style={styles.row}>
      <Text style={type.caption}>{label}</Text>
      <Text style={[type.body, styles.value, tone === 'ok' && { color: colors.ok }, tone === 'bad' && { color: colors.danger }]} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

export default function Settings() {
  const { status, refresh } = useBackendStatus();
  const h = status.state === 'online' ? status.health : null;
  const [apiUrl, setApiUrl] = useState('');
  const [appToken, setAppToken] = useState('');
  const [persist, setPersist] = useState(false);
  const [saved, setSaved] = useState(false);

  // Read device-local values after mount (keeps the web pre-render consistent).
  useEffect(() => {
    const c = getConnection();
    setApiUrl(c.apiUrl);
    setAppToken(c.appToken);
    setPersist(canPersistConnection());
  }, []);

  const save = () => {
    const next = saveConnection({ apiUrl, appToken });
    setApiUrl(next.apiUrl);
    setSaved(true);
    void refresh();
  };

  return (
    <Screen>
      <Header title="System" />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={type.label}>CONNECTION</Text>
        <View style={styles.card}>
          <Text style={[type.caption, styles.fieldLabel]}>Backend URL</Text>
          <TextInput
            style={styles.input}
            value={apiUrl}
            onChangeText={(t) => {
              setApiUrl(t);
              setSaved(false);
            }}
            placeholder="https://your-backend.example.com"
            placeholderTextColor={colors.textFaint}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            accessibilityLabel="Backend URL"
          />
          <Text style={[type.caption, styles.fieldLabel]}>App token</Text>
          <TextInput
            style={styles.input}
            value={appToken}
            onChangeText={(t) => {
              setAppToken(t);
              setSaved(false);
            }}
            placeholder="RUSH_APP_TOKEN from the backend"
            placeholderTextColor={colors.textFaint}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            accessibilityLabel="App token"
          />
          <Pressable onPress={save} style={({ pressed }) => [styles.button, styles.saveButton, pressed && { opacity: 0.7 }]} accessibilityRole="button">
            <Text style={styles.buttonText}>{saved ? 'Saved' : 'Save & connect'}</Text>
          </Pressable>
          <Text style={[type.caption, styles.hint]}>
            {persist
              ? 'Stored only on this device (in this browser).'
              : 'Kept until the app restarts. For a permanent value use app/.env.'}
          </Text>
        </View>

        <Text style={[type.label, { marginTop: space.lg }]}>BACKEND</Text>
        <View style={styles.card}>
          <Row
            label="Status"
            value={status.state === 'checking' ? 'Checking…' : status.state === 'online' ? 'Online' : status.error.message}
            tone={status.state === 'online' ? 'ok' : status.state === 'offline' ? 'bad' : undefined}
          />
          <Row label="AI model" value={h ? h.model : '—'} />
          <Row label="AI configured" value={h ? (h.ai_configured ? 'Yes' : 'No: set ANTHROPIC_API_KEY on the server') : '—'} tone={h ? (h.ai_configured ? 'ok' : 'bad') : undefined} />
          <Row
            label="Storage"
            value={h ? (h.storage === 'postgres' ? 'PostgreSQL (permanent)' : 'SQLite (lost on free hosting restarts)') : '—'}
            tone={h ? (h.storage === 'postgres' ? 'ok' : undefined) : undefined}
          />
          <Row label="Web search" value={h ? (h.web_search ? 'On' : 'Off') : '—'} />
          <Row label="Backend version" value={h ? h.version : '—'} />
        </View>
        <Pressable onPress={refresh} style={({ pressed }) => [styles.button, pressed && { opacity: 0.7 }]} accessibilityRole="button">
          <Text style={styles.buttonText}>Check again</Text>
        </Pressable>
        <Text style={[type.caption, { marginTop: space.lg }]}>
          The Anthropic API key is stored only on the backend and is never sent to this app.
        </Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: space.xl, gap: space.md },
  card: { borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, padding: space.lg },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.lg, paddingVertical: space.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  value: { flexShrink: 1, textAlign: 'right', fontSize: 15 },
  fieldLabel: { marginBottom: space.xs },
  input: {
    color: colors.text,
    fontSize: 15,
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 2,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(0,0,0,0.25)',
    marginBottom: space.md,
  },
  hint: { marginTop: space.sm },
  button: { alignSelf: 'flex-start', paddingVertical: space.sm, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong },
  saveButton: { marginTop: space.xs },
  buttonText: { ...type.body, color: colors.cyan, fontWeight: '600' },
});
