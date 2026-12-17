import type { SignalMessage } from '../core/protocol';

export interface Subscription {
  remove(): void;
}

export interface ServerInfo {
  roomId: string;
  port: number;
  ipAddress: string | null;
}

export interface SignalingTransport {
  startServer(preferredPort: number): Promise<ServerInfo>;
  stopServer(): Promise<void>;
  connect(host: string, port: number, timeoutMs: number): Promise<string>;
  send(connectionId: string, message: SignalMessage): void;
  close(connectionId: string): void;
  onOpened(
    handler: (
      connectionId: string,
      remoteAddress: string,
      inbound: boolean,
    ) => void,
  ): Subscription;
  onMessage(
    handler: (connectionId: string, message: SignalMessage) => void,
  ): Subscription;
  onClosed(
    handler: (connectionId: string, reason: string) => void,
  ): Subscription;
}

export interface DiscoveredHost {
  serviceName: string;
  host: string;
  port: number;
  roomId: string;
  protocolVersion: number;
}

export interface ServiceDiscovery {
  advertise(serviceName: string, port: number, roomId: string): Promise<string>;
  stopAdvertising(): Promise<void>;
  startBrowsing(): Promise<void>;
  stopBrowsing(): Promise<void>;
  onResolved(handler: (host: DiscoveredHost) => void): Subscription;
  onLost(handler: (serviceName: string) => void): Subscription;
  onError(handler: (operation: string, code: number) => void): Subscription;
}

export interface NetworkSnapshot {
  isConnected: boolean;
  ipAddress: string | null;
  interfaceName: string | null;
}

export interface NetworkService {
  getSnapshot(): Promise<NetworkSnapshot>;
  getDeviceName(): string;
  startMonitoring(): void;
  stopMonitoring(): void;
  onChanged(handler: (snapshot: NetworkSnapshot) => void): Subscription;
}

export type AudioFocusState = 'gained' | 'lost' | 'lost-transient';
export type AudioRoute = 'speaker' | 'earpiece' | 'wired-headset' | 'bluetooth';

export interface AudioSession {
  start(speakerOn: boolean): Promise<boolean>;
  stop(): void;
  setSpeakerOn(enabled: boolean): void;
  onFocusChanged(handler: (state: AudioFocusState) => void): Subscription;
  onRouteChanged(handler: (route: AudioRoute) => void): Subscription;
}

export interface CallKeepAlive {
  start(title: string, body: string): Promise<void>;
  stop(): void;
  setKeepScreenOn(enabled: boolean): void;
}

export type PermissionResult = 'granted' | 'denied' | 'blocked';

export interface PermissionService {
  requestCallPermissions(): Promise<PermissionResult>;
  hasCallPermissions(): Promise<boolean>;
  openSettings(): Promise<void>;
}

export type AppVisibility = 'foreground' | 'background';

export interface AppLifecycle {
  current(): AppVisibility;
  onChange(handler: (visibility: AppVisibility) => void): Subscription;
}

export interface Logger {
  info(message: string, ...details: unknown[]): void;
  warn(message: string, ...details: unknown[]): void;
  error(message: string, ...details: unknown[]): void;
}
