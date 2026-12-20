import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Header } from '@/components/Header';
import { Screen } from '@/components/Screen';
import { config } from '@/config';
import { useBackendStatus } from '@/hooks/useBackendStatus';
import { colors, radius, space, type } from '@/theme/tokens';

function Row({ label, value, tone }: { label: string; value: string; tone?: 'ok' | 'bad' }) {
  return (
    <View style={styles.row}>
      <Text style={type.caption}>{label}</Text>
      <Text style={[type.body, styles.value, tone === 'ok' && { color: colors.ok }, tone === 'bad' && { color: colors.danger }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

export default function Settings() {
  const { status, refresh } = useBackendStatus();
  const h = status.state === 'online' ? status.health : null;

  return (
    <Screen>
      <Header title="System" />
      <View style={styles.body}>
        <Text style={type.label}>BACKEND</Text>
        <View style={styles.card}>
          <Row label="Server" value={config.apiUrl} />
          <Row
            label="Status"
            value={status.state === 'checking' ? 'Checking…' : status.state === 'online' ? 'Online' : status.error.message}
            tone={status.state === 'online' ? 'ok' : status.state === 'offline' ? 'bad' : undefined}
          />
          <Row label="AI model" value={h ? h.model : '—'} />
          <Row label="AI configured" value={h ? (h.ai_configured ? 'Yes' : 'No: set ANTHROPIC_API_KEY on the server') : '—'} tone={h ? (h.ai_configured ? 'ok' : 'bad') : undefined} />
          <Row label="Backend version" value={h ? h.version : '—'} />
          <Row label="App token" value={config.appToken ? 'Set' : 'Not set'} />
        </View>
        <Pressable onPress={refresh} style={({ pressed }) => [styles.button, pressed && { opacity: 0.7 }]} accessibilityRole="button">
          <Text style={styles.buttonText}>Check again</Text>
        </Pressable>
        <Text style={[type.caption, { marginTop: space.lg }]}>
          The Anthropic API key is stored only on the backend and is never sent to this app.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: space.xl, gap: space.md },
  card: { borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingHorizontal: space.lg },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.lg, paddingVertical: space.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  value: { flexShrink: 1, textAlign: 'right', fontSize: 15 },
  button: { alignSelf: 'flex-start', paddingVertical: space.sm, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong },
  buttonText: { ...type.body, color: colors.cyan, fontWeight: '600' },
});
