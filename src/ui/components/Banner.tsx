import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../theme';

type Tone = 'info' | 'warning' | 'danger';

const TONE_COLOR: Record<Tone, string> = {
  info: colors.primary,
  warning: colors.warning,
  danger: colors.danger,
};

export function Banner({
  tone = 'info',
  message,
  children,
}: {
  tone?: Tone;
  message: string;
  children?: React.ReactNode;
}) {
  return (
    <View
      style={[styles.banner, { borderLeftColor: TONE_COLOR[tone] }]}
      accessibilityRole="alert"
    >
      <Text style={styles.text}>{message}</Text>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.sm,
    borderLeftWidth: 4,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  text: { color: colors.text, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
});
