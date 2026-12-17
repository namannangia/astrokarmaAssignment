import NativeCallAudio from '../native/specs/NativeCallAudio';
import type {
  AudioFocusState,
  AudioRoute,
  AudioSession,
  Subscription,
} from './contracts';

export class NativeAudioSession implements AudioSession {
  start(speakerOn: boolean): Promise<boolean> {
    return NativeCallAudio.startSession(speakerOn);
  }

  stop(): void {
    NativeCallAudio.stopSession();
  }

  setSpeakerOn(enabled: boolean): void {
    NativeCallAudio.setSpeakerOn(enabled);
  }

  onFocusChanged(handler: (state: AudioFocusState) => void): Subscription {
    return NativeCallAudio.onAudioFocusChanged(e =>
      handler(e.state as AudioFocusState),
    );
  }

  onRouteChanged(handler: (route: AudioRoute) => void): Subscription {
    return NativeCallAudio.onAudioRouteChanged(e =>
      handler(e.route as AudioRoute),
    );
  }
}
