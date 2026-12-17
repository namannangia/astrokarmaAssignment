import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { LinkStatus } from '../../session/types';
import { LINK_COLOR, LINK_LABEL } from '../format';
import { colors, radius, spacing } from '../theme';

export function StatusPill({
  status,
  suffix,
}: {
  status: LinkStatus;
  suffix?: string;
}) {
  return (
    <View
      style={styles.pill}
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
    >
      <View style={[styles.dot, { backgroundColor: LINK_COLOR[status] }]} />
      <Text style={styles.text}>
        {LINK_LABEL[status]}
        {suffix ? ` ${suffix}` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.pill,
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.md,
  },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: spacing.sm },
  text: { color: colors.text, fontSize: 13, fontWeight: '500' },
});
