import NativeDiscovery from '../native/specs/NativeServiceDiscovery';
import type {
  DiscoveredHost,
  ServiceDiscovery,
  Subscription,
} from './contracts';

export class NativeServiceDiscovery implements ServiceDiscovery {
  advertise(
    serviceName: string,
    port: number,
    roomId: string,
  ): Promise<string> {
    return NativeDiscovery.advertise(serviceName, port, roomId);
  }

  stopAdvertising(): Promise<void> {
    return NativeDiscovery.stopAdvertising();
  }

  startBrowsing(): Promise<void> {
    return NativeDiscovery.startDiscovery();
  }

  stopBrowsing(): Promise<void> {
    return NativeDiscovery.stopDiscovery();
  }

  onResolved(handler: (host: DiscoveredHost) => void): Subscription {
    return NativeDiscovery.onServiceResolved(handler);
  }

  onLost(handler: (serviceName: string) => void): Subscription {
    return NativeDiscovery.onServiceLost(e => handler(e.serviceName));
  }

  onError(handler: (operation: string, code: number) => void): Subscription {
    return NativeDiscovery.onDiscoveryError(e => handler(e.operation, e.code));
  }
}
