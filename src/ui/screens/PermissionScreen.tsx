import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { PermissionGateStatus } from '../../session/PermissionGate';
import { Banner } from '../components/Banner';
import { Button } from '../components/Button';
import { Screen } from '../components/Screen';
import { colors, radius, spacing } from '../theme';

interface Props {
  status: PermissionGateStatus;
  onRequest: () => void;
  onOpenSettings: () => void;
}

const PERMISSIONS = [
  {
    name: 'Camera',
    purpose: 'Send your video to the other device',
    required: true,
  },
  {
    name: 'Microphone',
    purpose: 'Send your voice to the other device',
    required: true,
  },
  {
    name: 'Notifications',
    purpose: 'Show the ongoing-call notification',
    required: false,
  },
] as const;

export function PermissionScreen({ status, onRequest, onOpenSettings }: Props) {
  const blocked = status === 'blocked';

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.container}>
        <View>
          <Text style={styles.title}>Before you start</Text>
          <Text style={styles.subtitle}>
            Local P2P Call needs a few permissions to make video calls. Media
            goes straight to the other device and never leaves your network.
          </Text>

          <View style={styles.list}>
            {PERMISSIONS.map(permission => (
              <View key={permission.name} style={styles.row}>
                <View style={styles.rowText}>
                  <Text style={styles.name}>{permission.name}</Text>
                  <Text style={styles.purpose}>{permission.purpose}</Text>
                </View>
                <Text
                  style={[
                    styles.badge,
                    permission.required ? styles.required : styles.optional,
                  ]}
                >
                  {permission.required ? 'Required' : 'Optional'}
                </Text>
              </View>
            ))}
          </View>

          {status === 'denied' ? (
            <Banner
              tone="warning"
              message="Camera and microphone are both needed to make or receive calls."
            />
          ) : null}
          {blocked ? (
            <Banner
              tone="danger"
              message="Access was denied permanently. Open settings, allow Camera and Microphone, then come back."
            />
          ) : null}
        </View>

        {blocked ? (
          <Button label="Open settings" onPress={onOpenSettings} />
        ) : (
          <Button
            label={status === 'denied' ? 'Try again' : 'Allow access'}
            loading={status === 'requesting'}
            onPress={onRequest}
          />
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: spacing.lg,
    justifyContent: 'space-between',
  },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '800',
    marginTop: spacing.xl,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 24,
    marginTop: spacing.md,
  },
  list: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    marginVertical: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowText: { flex: 1, marginRight: spacing.md },
  name: { color: colors.text, fontSize: 16, fontWeight: '600' },
  purpose: { color: colors.textMuted, fontSize: 14, marginTop: 2 },
  badge: {
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  required: { color: colors.text, backgroundColor: colors.primary },
  optional: { color: colors.textMuted, backgroundColor: colors.surfaceRaised },
});
