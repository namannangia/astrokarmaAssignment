import type { CodegenTypes, TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export type AudioFocusEvent = {
  state: string;
};

export type AudioRouteEvent = {
  route: string;
};

export interface Spec extends TurboModule {
  startSession(speakerOn: boolean): Promise<boolean>;
  stopSession(): void;
  setSpeakerOn(enabled: boolean): void;

  readonly onAudioFocusChanged: CodegenTypes.EventEmitter<AudioFocusEvent>;
  readonly onAudioRouteChanged: CodegenTypes.EventEmitter<AudioRouteEvent>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('CallAudio');
