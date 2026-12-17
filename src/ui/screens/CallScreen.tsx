import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BaseSession } from '../../session/BaseSession';
import type { SessionState } from '../../session/types';
import { ControlButton } from '../components/ControlButton';
import { VideoSurface } from '../components/VideoSurface';
import { CALL_PHASE_LABEL } from '../format';
import { colors, radius, spacing } from '../theme';

interface Props {
  session: BaseSession;
  state: SessionState;
  onHangup: () => void;
}

export function CallScreen({ session, state, onHangup }: Props) {
  const insets = useSafeAreaInsets();
  const { media, call, peer } = state;
  const statusLabel = CALL_PHASE_LABEL[call.phase];
  const remoteName = peer?.name ?? 'Peer';
  const notices = [
    media.audioInterrupted &&
      'Audio interrupted by another app: microphone paused',
    !media.remoteAudioEnabled &&
      call.phase === 'active' &&
      `${remoteName} is muted`,
  ].filter(Boolean) as string[];

  return (
    <View style={styles.container}>
      <VideoSurface
        style={StyleSheet.absoluteFill}
        streamUrl={media.remoteStreamUrl}
        visible={media.remoteVideoEnabled}
        placeholder={
          media.remoteStreamUrl
            ? `${remoteName} turned off their camera`
            : statusLabel ?? 'Waiting for video…'
        }
      />

      <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
        <Text style={styles.peerName} numberOfLines={1}>
          {remoteName}
        </Text>
        {statusLabel ? <Text style={styles.status}>{statusLabel}</Text> : null}
        {notices.map(text => (
          <Text key={text} style={styles.notice}>
            {text}
          </Text>
        ))}
      </View>

      <VideoSurface
        style={[styles.localPreview, { top: insets.top + 80 }]}
        streamUrl={media.localStreamUrl}
        visible={media.cameraEnabled}
        placeholder="Camera off"
        mirror={media.facing === 'front'}
        zOrder={1}
      />

      <View
        style={[styles.controls, { paddingBottom: insets.bottom + spacing.lg }]}
      >
        <ControlButton
          label={media.micEnabled ? 'Mute' : 'Unmute'}
          glyph={media.micEnabled ? 'MIC' : 'OFF'}
          active={media.micEnabled}
          onPress={() => session.toggleMicrophone()}
        />
        <ControlButton
          label={media.cameraEnabled ? 'Camera off' : 'Camera on'}
          glyph={media.cameraEnabled ? 'CAM' : 'OFF'}
          active={media.cameraEnabled}
          onPress={() => session.toggleCamera()}
        />
        <ControlButton
          label="Flip"
          glyph="⟲"
          disabled={!media.cameraEnabled}
          onPress={() => session.switchCamera()}
        />
        <ControlButton
          label={media.speakerOn ? 'Speaker' : 'Earpiece'}
          glyph={media.speakerOn ? 'SPK' : 'EAR'}
          active={media.speakerOn}
          onPress={() => session.toggleSpeaker()}
        />
        <ControlButton label="End" glyph="✕" tone="danger" onPress={onHangup} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  topBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    backgroundColor: colors.overlay,
  },
  peerName: { color: colors.text, fontSize: 20, fontWeight: '700' },
  status: { color: colors.warning, fontSize: 14, marginTop: 2 },
  notice: { color: colors.warning, fontSize: 13, marginTop: spacing.xs },
  localPreview: {
    position: 'absolute',
    right: spacing.md,
    width: 110,
    height: 160,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
  },
  controls: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    paddingTop: spacing.md,
    backgroundColor: colors.overlay,
  },
});
