import NativeCallService from '../native/specs/NativeCallService';
import type { CallKeepAlive } from './contracts';

export class NativeCallKeepAlive implements CallKeepAlive {
  start(title: string, body: string): Promise<void> {
    return NativeCallService.start(title, body);
  }

  stop(): void {
    NativeCallService.stop();
  }

  setKeepScreenOn(enabled: boolean): void {
    NativeCallService.setKeepScreenOn(enabled);
  }
}
