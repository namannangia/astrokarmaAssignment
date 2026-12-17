import type { CodegenTypes, TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export type ResolvedServiceEvent = {
  serviceName: string;
  host: string;
  port: number;
  roomId: string;
  protocolVersion: number;
};

export type ServiceLostEvent = {
  serviceName: string;
};

export type DiscoveryErrorEvent = {
  operation: string;
  code: number;
};

export interface Spec extends TurboModule {
  advertise(serviceName: string, port: number, roomId: string): Promise<string>;
  stopAdvertising(): Promise<void>;
  startDiscovery(): Promise<void>;
  stopDiscovery(): Promise<void>;

  readonly onServiceResolved: CodegenTypes.EventEmitter<ResolvedServiceEvent>;
  readonly onServiceLost: CodegenTypes.EventEmitter<ServiceLostEvent>;
  readonly onDiscoveryError: CodegenTypes.EventEmitter<DiscoveryErrorEvent>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('ServiceDiscovery');
