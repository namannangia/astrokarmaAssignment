import { Screen } from '../components/Screen';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Role } from '../../session/types';
import { Button } from '../components/Button';
import { colors, spacing } from '../theme';

export function RoleSelectScreen({
  onSelect,
}: {
  onSelect: (role: Role) => void;
}) {
  return (
    <Screen>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Local P2P Call</Text>
          <Text style={styles.subtitle}>
            Direct video calls between two Android devices on the same Wi-Fi or
            hotspot. No internet or servers involved.
          </Text>
        </View>
        <View style={styles.options}>
          <Text style={styles.optionHint}>This device receives calls</Text>
          <Button label="Host a room" onPress={() => onSelect('host')} />
          <Text style={[styles.optionHint, styles.spacer]}>
            This device places the call
          </Text>
          <Button
            label="Join as client"
            onPress={() => onSelect('client')}
            variant="secondary"
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing.lg, justifyContent: 'space-between' },
  header: { marginTop: spacing.xl * 2 },
  title: { color: colors.text, fontSize: 32, fontWeight: '800' },
  subtitle: {
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 24,
    marginTop: spacing.md,
  },
  options: { marginBottom: spacing.xl },
  optionHint: {
    color: colors.textMuted,
    fontSize: 13,
    marginBottom: spacing.sm,
  },
  spacer: { marginTop: spacing.lg },
});
