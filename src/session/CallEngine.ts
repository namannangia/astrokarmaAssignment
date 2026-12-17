import { Disposables } from '../core/Disposables';
import type { IceCandidatePayload, SignalMessage } from '../core/protocol';
import type { LinkState, LocalMedia, PeerLink } from '../media/MediaFactory';
import type { Dependencies } from '../services/container';
import type { AudioFocusState } from '../services/contracts';
import type { MediaUiState, Role } from './types';

export interface CallEngineCallbacks {
  sendSignal(message: SignalMessage): void;
  onMediaChange(patch: Partial<MediaUiState>): void;
  onLinkState(state: LinkState): void;
  onError(context: string, error: unknown): void;
}

export class CallEngine {
  private readonly disposables = new Disposables();
  private local: LocalMedia | null = null;
  private peer: PeerLink | null = null;
  private disposed = false;
  private negotiation: Promise<void> = Promise.resolve();

  private micPreferred = true;
  private cameraPreferred = true;
  private speakerOn = true;
  private audioInterrupted = false;
  private backgrounded = false;

  constructor(
    readonly callId: string,
    private readonly role: Role,
    private readonly deps: Dependencies,
    private readonly callbacks: CallEngineCallbacks,
  ) {}

  get isDisposed(): boolean {
    return this.disposed;
  }

  async prepareMedia(): Promise<void> {
    if (this.local || this.disposed) {
      return;
    }
    const local = await this.deps.media.openLocalMedia('front');
    // dispose() may have run while getUserMedia was pending; the stream must not leak.
    if (this.disposed) {
      local.release();
      return;
    }
    this.local = local;
    this.backgrounded = this.deps.lifecycle.current() === 'background';
    this.disposables.add(this.deps.audio.onFocusChanged(this.handleAudioFocus));
    this.disposables.add(
      this.deps.audio.onRouteChanged(route =>
        this.callbacks.onMediaChange({ audioRoute: route }),
      ),
    );
    await this.deps.audio.start(this.speakerOn);
    this.deps.keepAlive.setKeepScreenOn(true);
    await this.deps.keepAlive
      .start('Video call in progress', 'Tap to return to the call')
      .catch(error => this.callbacks.onError('keep-alive', error));
    this.applyTrackState();
    this.callbacks.onMediaChange({
      localStreamUrl: local.streamUrl,
      facing: local.facing,
    });
  }

  openPeerLink(): void {
    if (this.peer || this.disposed || !this.local) {
      return;
    }
    this.peer = this.deps.media.createPeerLink(this.local, {
      onLocalCandidate: candidate =>
        this.send({ type: 'ice-candidate', candidate }),
      onRemoteStream: streamUrl =>
        this.callbacks.onMediaChange({ remoteStreamUrl: streamUrl }),
      onStateChange: state => {
        if (state === 'connected') {
          this.publishMediaState();
        }
        this.callbacks.onLinkState(state);
      },
    });
  }

  sendOffer(iceRestart: boolean): Promise<void> {
    return this.enqueue('offer', async peer => {
      if (!peer.isStable) {
        this.deps.logger.warn('Skipped offer: negotiation already in progress');
        return;
      }
      const sdp = await peer.createOffer(iceRestart);
      this.send({ type: 'offer', sdp, iceRestart });
    });
  }

  handleOffer(sdp: string): Promise<void> {
    return this.enqueue('answer', async peer => {
      const answer = await peer.acceptOffer(sdp);
      this.send({ type: 'answer', sdp: answer });
    });
  }

  handleAnswer(sdp: string): Promise<void> {
    return this.enqueue('remote-answer', peer => peer.acceptAnswer(sdp));
  }

  handleCandidate(candidate: IceCandidatePayload): Promise<void> {
    return this.enqueue('candidate', peer =>
      peer.addRemoteCandidate(candidate),
    );
  }

  handleRemoteMediaState(audio: boolean, video: boolean): void {
    this.callbacks.onMediaChange({
      remoteAudioEnabled: audio,
      remoteVideoEnabled: video,
    });
  }

  toggleMicrophone(): void {
    this.micPreferred = !this.micPreferred;
    this.applyTrackState();
  }

  toggleCamera(): void {
    this.cameraPreferred = !this.cameraPreferred;
    this.applyTrackState();
  }

  async switchCamera(): Promise<void> {
    if (!this.local || !this.cameraPreferred) {
      return;
    }
    try {
      const facing = await this.local.switchCamera();
      this.callbacks.onMediaChange({ facing });
    } catch (error) {
      this.callbacks.onError('switch-camera', error);
    }
  }

  toggleSpeaker(): void {
    this.speakerOn = !this.speakerOn;
    this.deps.audio.setSpeakerOn(this.speakerOn);
    this.callbacks.onMediaChange({ speakerOn: this.speakerOn });
  }

  setBackgrounded(backgrounded: boolean): void {
    this.backgrounded = backgrounded;
    this.applyTrackState();
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.disposables.dispose();
    this.peer?.close();
    this.peer = null;
    this.local?.release();
    this.local = null;
    this.deps.audio.stop();
    this.deps.keepAlive.stop();
    this.deps.keepAlive.setKeepScreenOn(false);
  }

  // Preferences (what the user chose) are kept apart from temporary overrides
  // (background, audio interruption) so restoring an override never clobbers a user choice.
  private applyTrackState(): void {
    if (!this.local) {
      return;
    }
    const micEnabled = this.micPreferred && !this.audioInterrupted;
    const videoEnabled = this.cameraPreferred && !this.backgrounded;
    this.local.setAudioEnabled(micEnabled);
    this.local.setVideoEnabled(videoEnabled);
    this.callbacks.onMediaChange({
      micEnabled: this.micPreferred,
      cameraEnabled: this.cameraPreferred,
      audioInterrupted: this.audioInterrupted,
      videoPausedInBackground: this.backgrounded && this.cameraPreferred,
    });
    this.publishMediaState();
  }

  private publishMediaState(): void {
    if (!this.peer) {
      return;
    }
    this.send({
      type: 'media-state',
      audio: this.micPreferred && !this.audioInterrupted,
      video: this.cameraPreferred && !this.backgrounded,
    });
  }

  private handleAudioFocus = (state: AudioFocusState) => {
    this.audioInterrupted = state !== 'gained';
    this.deps.logger.info(`Audio focus ${state} (${this.role})`);
    this.applyTrackState();
  };

  private send(
    message: DistributiveOmit<SignalMessage, 'callId'> | SignalMessage,
  ): void {
    if (this.disposed) {
      return;
    }
    this.callbacks.sendSignal({
      ...message,
      callId: this.callId,
    } as SignalMessage);
  }

  // SDP/ICE operations must run strictly in order; a failure is reported but never blocks later steps.
  private enqueue(
    label: string,
    operation: (peer: PeerLink) => Promise<void>,
  ): Promise<void> {
    const run = async () => {
      if (this.disposed || !this.peer) {
        return;
      }
      try {
        await operation(this.peer);
      } catch (error) {
        if (!this.disposed) {
          this.callbacks.onError(label, error);
        }
      }
    };
    this.negotiation = this.negotiation.then(run, run);
    return this.negotiation;
  }
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;
