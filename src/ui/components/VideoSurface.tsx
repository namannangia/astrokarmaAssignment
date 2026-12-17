import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { RTCView } from 'react-native-webrtc';
import { colors } from '../theme';

interface Props {
  streamUrl: string | null;
  visible: boolean;
  placeholder: string;
  mirror?: boolean;
  zOrder?: number;
  style?: StyleProp<ViewStyle>;
}

export function VideoSurface({
  streamUrl,
  visible,
  placeholder,
  mirror,
  zOrder = 0,
  style,
}: Props) {
  return (
    <View style={[styles.container, style]}>
      {streamUrl && visible ? (
        <RTCView
          streamURL={streamUrl}
          style={StyleSheet.absoluteFill}
          objectFit="cover"
          mirror={mirror}
          zOrder={zOrder}
        />
      ) : (
        <View style={styles.placeholder}>
          <Text style={styles.placeholderText}>{placeholder}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: colors.surface, overflow: 'hidden' },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  placeholderText: {
    color: colors.textMuted,
    fontSize: 13,
    textAlign: 'center',
  },
});
