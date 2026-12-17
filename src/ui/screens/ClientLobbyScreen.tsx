import { Screen } from '../components/Screen';
import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SIGNALING } from '../../config/constants';
import type { ClientSession, HostTarget } from '../../session/ClientSession';
import type { SessionState } from '../../session/types';
import type { DiscoveredHost } from '../../services/contracts';
import { Banner } from '../components/Banner';
import { Button } from '../components/Button';
import { Card, InfoRow } from '../components/Card';
import { PermissionNotice } from '../components/PermissionNotice';
import { StatusPill } from '../components/StatusPill';
import { END_REASON_LABEL } from '../format';
import { colors, radius, spacing } from '../theme';
import { ScreenHeader } from './ScreenHeader';

interface Props {
  session: ClientSession;
  state: SessionState;
  onBack: () => void;
}

export function ClientLobbyScreen({ session, state, onBack }: Props) {
  const { link, peer, call, network, permission, discoveredHosts } = state;
  const [host, setHost] = useState('');
  const [port, setPort] = useState(String(SIGNALING.defaultPort));
  const [roomId, setRoomId] = useState('');

  const connected = link.status === 'connected';
  const busy = link.status === 'connecting' || link.status === 'reconnecting';
  const showForm = !connected && !busy;

  const connect = (target: HostTarget) => {
    setHost(target.host);
    setPort(String(target.port));
    setRoomId(target.roomId);
    session.connect(target);
  };

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <ScreenHeader title="Client" onBack={onBack} />
        <StatusPill
          status={link.status}
          suffix={
            link.status === 'reconnecting'
              ? `(attempt ${link.reconnectAttempt})`
              : undefined
          }
        />
        <View style={styles.gap} />

        {!network.isConnected ? (
          <Banner
            tone="warning"
            message="Not on a Wi-Fi network or hotspot. Join the host's network first."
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

        {connected || busy ? (
          <Card title="Host">
            <InfoRow label="Device" value={peer?.name ?? '—'} />
            <InfoRow label="Address" value={peer?.address ?? host} />
            <InfoRow label="Room ID" value={roomId} />
          </Card>
        ) : null}

        {connected ? (
          <>
            <Button
              label="Start video call"
              variant="success"
              onPress={() => session.startVideoCall()}
            />
            <View style={styles.gap} />
            <Button
              label="Disconnect"
              variant="secondary"
              onPress={() => session.disconnect()}
            />
          </>
        ) : null}
        {busy ? (
          <Button
            label="Cancel"
            variant="secondary"
            onPress={() => session.disconnect()}
          />
        ) : null}

        {showForm ? (
          <>
            <Card title={`Nearby hosts (${discoveredHosts.length})`}>
              {discoveredHosts.length === 0 ? (
                <Text style={styles.muted}>Searching the local network…</Text>
              ) : (
                discoveredHosts.map(item => (
                  <DiscoveredHostRow
                    key={item.serviceName}
                    host={item}
                    onPress={() => connect(item)}
                  />
                ))
              )}
            </Card>

            <Card title="Connect manually">
              <Field
                label="Host IP"
                value={host}
                onChangeText={setHost}
                placeholder="192.168.1.20"
                keyboardType="decimal-pad"
              />
              <Field
                label="Port"
                value={port}
                onChangeText={setPort}
                keyboardType="number-pad"
              />
              <Field
                label="Room ID"
                value={roomId}
                onChangeText={text => setRoomId(text.toUpperCase())}
                placeholder="ABC234"
                autoCapitalize="characters"
                maxLength={6}
              />
              <Button
                label="Connect"
                onPress={() => connect({ host, port: Number(port), roomId })}
                disabled={!host || !roomId}
              />
            </Card>
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function DiscoveredHostRow({
  host,
  onPress,
}: {
  host: DiscoveredHost;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Connect to ${host.serviceName}`}
      style={({ pressed }) => [styles.hostRow, pressed && styles.pressed]}
    >
      <Text style={styles.hostName} numberOfLines={1}>
        {host.serviceName}
      </Text>
      <Text style={styles.muted}>
        {host.host}:{host.port} · Room {host.roomId}
      </Text>
    </Pressable>
  );
}

function Field({
  label,
  ...input
}: React.ComponentProps<typeof TextInput> & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.input}
        placeholderTextColor={colors.textMuted}
        autoCorrect={false}
        accessibilityLabel={label}
        {...input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg },
  gap: { height: spacing.md },
  muted: { color: colors.textMuted, fontSize: 13 },
  hostRow: {
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pressed: { opacity: 0.6 },
  hostName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 2,
  },
  field: { marginBottom: spacing.md },
  fieldLabel: {
    color: colors.textMuted,
    fontSize: 13,
    marginBottom: spacing.xs,
  },
  input: {
    backgroundColor: colors.surfaceRaised,
    color: colors.text,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    fontSize: 16,
  },
});
