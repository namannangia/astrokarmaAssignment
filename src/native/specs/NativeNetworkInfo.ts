import type { CodegenTypes, TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export type NetworkSnapshot = {
  isConnected: boolean;
  ipAddress: string | null;
  interfaceName: string | null;
};

export interface Spec extends TurboModule {
  getSnapshot(): Promise<NetworkSnapshot>;
  getDeviceName(): string;
  startMonitoring(): void;
  stopMonitoring(): void;

  readonly onNetworkChanged: CodegenTypes.EventEmitter<NetworkSnapshot>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('NetworkInfo');
