import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  start(title: string, body: string): Promise<void>;
  stop(): void;
  setKeepScreenOn(enabled: boolean): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('CallService');
