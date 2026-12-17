import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../theme';

interface Props {
  label: string;
  glyph: string;
  onPress: () => void;
  active?: boolean;
  tone?: 'default' | 'danger';
  disabled?: boolean;
}

export function ControlButton({
  label,
  glyph,
  onPress,
  active = true,
  tone = 'default',
  disabled,
}: Props) {
  const background =
    tone === 'danger'
      ? colors.danger
      : active
      ? colors.surfaceRaised
      : colors.text;
  const foreground =
    tone === 'danger' || active ? colors.text : colors.background;
  return (
    <View style={styles.wrapper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !!disabled, selected: !active }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          styles.circle,
          {
            backgroundColor: background,
            opacity: disabled ? 0.4 : pressed ? 0.75 : 1,
          },
        ]}
      >
        <Text style={[styles.glyph, { color: foreground }]}>{glyph}</Text>
      </Pressable>
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { alignItems: 'center', width: 72 },
  circle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyph: { fontSize: 20, fontWeight: '700' },
  label: { color: colors.text, fontSize: 11, marginTop: spacing.xs },
});
