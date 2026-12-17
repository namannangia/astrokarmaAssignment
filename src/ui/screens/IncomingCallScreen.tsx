import { Screen } from '../components/Screen';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { colors, spacing } from '../theme';

interface Props {
  callerName: string;
  onAccept: () => void;
  onReject: () => void;
}

export function IncomingCallScreen({ callerName, onAccept, onReject }: Props) {
  return (
    <Screen>
      <View style={styles.container}>
        <View style={styles.center}>
          <Text style={styles.caption}>Incoming video call</Text>
          <Text style={styles.name} accessibilityRole="header">
            {callerName}
          </Text>
        </View>
        <View style={styles.actions}>
          <Button
            label="Decline"
            variant="danger"
            onPress={onReject}
            style={styles.action}
          />
          <Button
            label="Accept"
            variant="success"
            onPress={onAccept}
            style={styles.action}
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing.lg, justifyContent: 'space-between' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  caption: { color: colors.textMuted, fontSize: 16, marginBottom: spacing.sm },
  name: {
    color: colors.text,
    fontSize: 30,
    fontWeight: '800',
    textAlign: 'center',
  },
  actions: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.xl },
  action: { flex: 1 },
});
