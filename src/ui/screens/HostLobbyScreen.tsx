import { Screen } from '../components/Screen';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { HostSession } from '../../session/HostSession';
import type { SessionState } from '../../session/types';
import { Banner } from '../components/Banner';
import { Button } from '../components/Button';
import { Card, InfoRow } from '../components/Card';
import { PermissionNotice } from '../components/PermissionNotice';
import { StatusPill } from '../components/StatusPill';
import { END_REASON_LABEL } from '../format';
import { spacing } from '../theme';
import { ScreenHeader } from './ScreenHeader';

interface Props {
  session: HostSession;
  state: SessionState;
  onBack: () => void;
}

export function HostLobbyScreen({ session, state, onBack }: Props) {
  const { link, room, peer, call, network, permission } = state;
  const running = room !== null;
  const ipAddress = room?.ipAddress ?? network.ipAddress;

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.container}>
        <ScreenHeader title="Host" onBack={onBack} />
        <StatusPill status={link.status} />
        <View style={styles.gap} />

        {!network.isConnected ? (
          <Banner
            tone="warning"
            message="Not on a Wi-Fi network or hotspot. Connect both devices to the same network."
          />
        ) : null}
        {link.error ? <Banner tone="danger" message={link.error} /> : null}
        {call.phase === 'ended' && call.endReason ? (
          <Banner message={END_REASON_LABEL[call.endReason]} />
        ) : null}
        <PermissionNotice
          permission={permission}
          onRetry={() => session.requestPermissions()}
          onOpenSettings={() => session.openPermissionSettings()}
        />

        {running ? (
          <Card title="Connection details">
            <InfoRow label="Room ID" value={room.roomId} />
            <InfoRow label="IP address" value={ipAddress ?? 'Unavailable'} />
            <InfoRow label="Port" value={String(room.port)} />
            <InfoRow
              label="Discoverable"
              value={room.serviceName ? 'Yes (NSD)' : 'Manual only'}
            />
          </Card>
        ) : null}

        {running ? (
          <Card title="Client">
            <InfoRow label="Device" value={peer?.name ?? 'Waiting…'} />
            {peer?.address ? (
              <InfoRow label="Address" value={peer.address} />
            ) : null}
          </Card>
        ) : null}

        <View style={styles.gap} />
        {running ? (
          <Button
            label="Stop server"
            variant="danger"
            onPress={() => session.stopHosting()}
          />
        ) : (
          <Button
            label="Start server"
            loading={link.status === 'starting'}
            onPress={() => session.startHosting()}
          />
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg },
  gap: { height: spacing.md },
});
