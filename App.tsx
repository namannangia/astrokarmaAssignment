import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PermissionGate } from './src/session/PermissionGate';
import type { Role } from './src/session/types';
import { createPermissionDependencies } from './src/services/container';
import { ClientRoot } from './src/ui/screens/ClientRoot';
import { HostRoot } from './src/ui/screens/HostRoot';
import { PermissionScreen } from './src/ui/screens/PermissionScreen';
import { RoleSelectScreen } from './src/ui/screens/RoleSelectScreen';
import { colors } from './src/ui/theme';

export default function App() {
  const gate = usePermissionGate();

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <View style={styles.root}>{gate ? <GatedApp gate={gate} /> : null}</View>
    </SafeAreaProvider>
  );
}

function GatedApp({ gate }: { gate: PermissionGate }) {
  const { status } = useSyncExternalStore(
    gate.store.subscribe,
    gate.store.getState,
  );
  const [role, setRole] = useState<Role | null>(null);
  const exit = () => setRole(null);

  if (status === 'checking') {
    return null;
  }
  if (status !== 'granted') {
    return (
      <PermissionScreen
        status={status}
        onRequest={() => gate.request()}
        onOpenSettings={() => {
          gate.openSettings().catch(() => undefined);
        }}
      />
    );
  }
  if (role === 'host') {
    return <HostRoot onExit={exit} />;
  }
  if (role === 'client') {
    return <ClientRoot onExit={exit} />;
  }
  return <RoleSelectScreen onSelect={setRole} />;
}

function usePermissionGate(): PermissionGate | null {
  const [gate, setGate] = useState<PermissionGate | null>(null);

  useEffect(() => {
    const { permissions, lifecycle } = createPermissionDependencies();
    const instance = new PermissionGate(permissions, lifecycle);
    setGate(instance);
    instance
      .init()
      .catch(error => console.error('[PermissionGate] init failed', error));
    return () => instance.dispose();
  }, []);

  return gate;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
});
