import NativeLocalSignaling from '../native/specs/NativeLocalSignaling';
import {
  decodeMessage,
  encodeMessage,
  type SignalMessage,
} from '../core/protocol';
import type {
  Logger,
  ServerInfo,
  SignalingTransport,
  Subscription,
} from './contracts';

export class NativeSignalingTransport implements SignalingTransport {
  constructor(private readonly logger: Logger) {}

  startServer(preferredPort: number): Promise<ServerInfo> {
    return NativeLocalSignaling.startLocalServer(preferredPort);
  }

  stopServer(): Promise<void> {
    return NativeLocalSignaling.stopLocalServer();
  }

  connect(host: string, port: number, timeoutMs: number): Promise<string> {
    return NativeLocalSignaling.connectToHost(host, port, timeoutMs);
  }

  send(connectionId: string, message: SignalMessage): void {
    NativeLocalSignaling.send(connectionId, encodeMessage(message));
  }

  close(connectionId: string): void {
    NativeLocalSignaling.closeConnection(connectionId);
  }

  onOpened(
    handler: (
      connectionId: string,
      remoteAddress: string,
      inbound: boolean,
    ) => void,
  ): Subscription {
    return NativeLocalSignaling.onConnectionOpened(e =>
      handler(e.connectionId, e.remoteAddress, e.inbound),
    );
  }

  onMessage(
    handler: (connectionId: string, message: SignalMessage) => void,
  ): Subscription {
    return NativeLocalSignaling.onFrameReceived(e => {
      const message = decodeMessage(e.payload);
      if (message) {
        handler(e.connectionId, message);
      } else {
        this.logger.warn('Dropped malformed signaling frame', e.connectionId);
      }
    });
  }

  onClosed(
    handler: (connectionId: string, reason: string) => void,
  ): Subscription {
    return NativeLocalSignaling.onConnectionClosed(e =>
      handler(e.connectionId, e.reason),
    );
  }
}
