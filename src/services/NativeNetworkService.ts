import NativeNetworkInfo from '../native/specs/NativeNetworkInfo';
import type {
  NetworkService,
  NetworkSnapshot,
  Subscription,
} from './contracts';

export class NativeNetworkService implements NetworkService {
  getSnapshot(): Promise<NetworkSnapshot> {
    return NativeNetworkInfo.getSnapshot();
  }

  getDeviceName(): string {
    return NativeNetworkInfo.getDeviceName();
  }

  startMonitoring(): void {
    NativeNetworkInfo.startMonitoring();
  }

  stopMonitoring(): void {
    NativeNetworkInfo.stopMonitoring();
  }

  onChanged(handler: (snapshot: NetworkSnapshot) => void): Subscription {
    return NativeNetworkInfo.onNetworkChanged(handler);
  }
}
