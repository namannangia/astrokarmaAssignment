import type { CodegenTypes, TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export type ServerInfo = {
  roomId: string;
  port: number;
  ipAddress: string | null;
};

export type ConnectionOpenedEvent = {
  connectionId: string;
  remoteAddress: string;
  inbound: boolean;
};

export type FrameReceivedEvent = {
  connectionId: string;
  payload: string;
};

export type ConnectionClosedEvent = {
  connectionId: string;
  reason: string;
};

export interface Spec extends TurboModule {
  startLocalServer(preferredPort: number): Promise<ServerInfo>;
  stopLocalServer(): Promise<void>;
  connectToHost(host: string, port: number, timeoutMs: number): Promise<string>;
  send(connectionId: string, payload: string): void;
  closeConnection(connectionId: string): void;

  readonly onConnectionOpened: CodegenTypes.EventEmitter<ConnectionOpenedEvent>;
  readonly onFrameReceived: CodegenTypes.EventEmitter<FrameReceivedEvent>;
  readonly onConnectionClosed: CodegenTypes.EventEmitter<ConnectionClosedEvent>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('LocalSignaling');
