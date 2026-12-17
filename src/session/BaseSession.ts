import { CALL, RECONNECT } from '../config/constants';
import {
  isCallLive,
  reduceCall,
  type CallEndReason,
  type CallEvent,
  type CallPhase,
} from '../core/callMachine';
import { Disposables } from '../core/Disposables';
import type { SignalMessage } from '../core/protocol';
import { Store } from '../core/Store';
import type { LinkState } from '../media/MediaFactory';
import type { Dependencies } from '../services/container';
import type { AppVisibility, NetworkSnapshot } from '../services/contracts';
import { CallEngine } from './CallEngine';
import {
  createInitialState,
  initialMediaState,
  type MediaUiState,
  type Role,
  type SessionState,
} from './types';

const ENDED_DISPLAY_MS = 2_500;

const HANGUP_TO_END_REASON: Record<string, CallEndReason> = {
  user: 'remote-hangup',
  'connection-lost': 'connection-lost',
  error: 'error',
};

export abstract class BaseSession {
  readonly store: Store<SessionState>;
  protected readonly disposables = new Disposables();
  protected engine: CallEngine | null = null;
  private phaseTimers = new Disposables();
  private disposed = false;

  protected constructor(role: Role, protected readonly deps: Dependencies) {
    this.store = new Store(
      createInitialState(role, deps.network.getDeviceName()),
    );
  }

  get state(): SessionState {
    return this.store.getState();
  }

  async init(): Promise<void> {
    this.disposables.add(this.deps.network.onChanged(this.handleNetworkChange));
    this.disposables.add(
      this.deps.lifecycle.onChange(this.handleVisibilityChange),
    );
    this.disposables.add(
      this.deps.signaling.onOpened((id, address, inbound) =>
        this.onTransportOpened(id, address, inbound),
      ),
    );
    this.disposables.add(
      this.deps.signaling.onMessage((id, message) =>
        this.onTransportMessage(id, message),
      ),
    );
    this.disposables.add(
      this.deps.signaling.onClosed((id, reason) =>
        this.onTransportClosed(id, reason),
      ),
    );
    this.deps.network.startMonitoring();
    this.disposables.add(() => this.deps.network.stopMonitoring());
    this.handleNetworkChange(await this.deps.network.getSnapshot());
  }

  toggleMicrophone(): void {
    this.engine?.toggleMicrophone();
  }

  toggleCamera(): void {
    this.engine?.toggleCamera();
  }

  switchCamera(): void {
    this.engine?.switchCamera();
  }

  toggleSpeaker(): void {
    this.engine?.toggleSpeaker();
  }

  endCall(): void {
    const { call } = this.state;
    if (!isCallLive(call) || !call.callId) {
      return;
    }
    this.sendToPeer({ type: 'hangup', callId: call.callId, reason: 'user' });
    this.transition({ type: 'END', reason: 'local-hangup' });
  }

  async requestPermissions(): Promise<boolean> {
    const result = await this.deps.permissions.requestCallPermissions();
    this.patch({ permission: result === 'granted' ? null : result });
    return result === 'granted';
  }

  openPermissionSettings(): void {
    this.deps.permissions
      .openSettings()
      .catch(error => this.deps.logger.warn('openSettings', error));
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    const { call } = this.state;
    if (isCallLive(call) && call.callId) {
      this.sendToPeer({ type: 'hangup', callId: call.callId, reason: 'user' });
    }
    this.releaseEngine();
    this.phaseTimers.dispose();
    this.disposables.dispose();
    this.onDispose();
    this.store.clear();
  }

  protected abstract sendToPeer(message: SignalMessage): boolean;
  protected abstract onTransportOpened(
    connectionId: string,
    address: string,
    inbound: boolean,
  ): void;
  protected abstract onTransportMessage(
    connectionId: string,
    message: SignalMessage,
  ): void;
  protected abstract onTransportClosed(
    connectionId: string,
    reason: string,
  ): void;
  protected abstract onMediaLinkState(state: LinkState): void;
  protected abstract onDispose(): void;

  protected onNetworkRestored(): void {}

  protected get isDisposed(): boolean {
    return this.disposed;
  }

  protected patch(partial: Partial<SessionState>): void {
    this.store.update(state => ({ ...state, ...partial }));
  }

  protected patchLink(partial: Partial<SessionState['link']>): void {
    this.store.update(state => ({
      ...state,
      link: { ...state.link, ...partial },
    }));
  }

  protected patchMedia(partial: Partial<MediaUiState>): void {
    this.store.update(state => ({
      ...state,
      media: { ...state.media, ...partial },
    }));
  }

  // The only place call state changes; side effects run only when the reducer accepts the event.
  protected transition(event: CallEvent): boolean {
    if (this.disposed) {
      return false;
    }
    const previous = this.state.call;
    const next = reduceCall(previous, event);
    if (next === previous) {
      this.deps.logger.info(`Ignored ${event.type} in phase ${previous.phase}`);
      return false;
    }
    this.patch({ call: next });
    this.onPhaseEntered(next.phase, previous.phase);
    return true;
  }

  protected async startEngine(callId: string): Promise<CallEngine | null> {
    if (this.disposed) {
      return null;
    }
    this.releaseEngine();
    const engine: CallEngine = new CallEngine(
      callId,
      this.state.role,
      this.deps,
      {
        sendSignal: message => this.sendToPeer(message),
        onMediaChange: patch => !engine.isDisposed && this.patchMedia(patch),
        onLinkState: state => !engine.isDisposed && this.handleLinkState(state),
        onError: (context, error) =>
          this.deps.logger.error(`CallEngine ${context}`, error),
      },
    );
    this.engine = engine;
    try {
      await engine.prepareMedia();
      return engine.isDisposed ? null : engine;
    } catch (error) {
      this.deps.logger.error('Failed to start local media', error);
      if (this.engine === engine) {
        this.transition({ type: 'END', reason: 'error' });
      }
      return null;
    }
  }

  protected handleCallSignal(message: SignalMessage): void {
    const { callId } = this.state.call;
    if (!('callId' in message) || message.callId !== callId) {
      return;
    }
    const engine = this.engine;
    switch (message.type) {
      case 'offer':
        engine?.handleOffer(message.sdp);
        break;
      case 'answer':
        engine?.handleAnswer(message.sdp);
        break;
      case 'ice-candidate':
        engine?.handleCandidate(message.candidate);
        break;
      case 'media-state':
        engine?.handleRemoteMediaState(message.audio, message.video);
        break;
      case 'hangup':
        this.transition({
          type: 'END',
          reason: HANGUP_TO_END_REASON[message.reason],
        });
        break;
    }
  }

  protected endCallLocally(reason: CallEndReason, notifyPeer: boolean): void {
    const { call } = this.state;
    if (notifyPeer && isCallLive(call) && call.callId) {
      const wireReason =
        reason === 'connection-lost' ? 'connection-lost' : 'error';
      this.sendToPeer({
        type: 'hangup',
        callId: call.callId,
        reason: wireReason,
      });
    }
    this.transition({ type: 'END', reason });
  }

  private handleLinkState(state: LinkState): void {
    if (state === 'connected') {
      this.transition({ type: 'MEDIA_CONNECTED' });
    } else if (state === 'disconnected' || state === 'failed') {
      this.transition({ type: 'MEDIA_INTERRUPTED' });
    }
    this.onMediaLinkState(state);
  }

  private onPhaseEntered(phase: CallPhase, previous: CallPhase): void {
    if (phase === previous) {
      return;
    }
    this.phaseTimers.disposeAll();
    switch (phase) {
      case 'incoming':
      case 'outgoing':
        this.phaseTimers.setTimeout(
          () => this.onRingTimeout(),
          CALL.ringTimeoutMs,
        );
        break;
      case 'connecting':
        this.phaseTimers.setTimeout(
          () => this.endCallLocally('connection-lost', true),
          CALL.mediaConnectTimeoutMs,
        );
        break;
      case 'reconnecting':
        this.phaseTimers.setTimeout(
          () => this.endCallLocally('connection-lost', true),
          RECONNECT.hostGracePeriodMs,
        );
        break;
      case 'ended':
        this.releaseEngine();
        this.phaseTimers.setTimeout(
          () => this.transition({ type: 'RESET' }),
          ENDED_DISPLAY_MS,
        );
        break;
    }
  }

  protected abstract onRingTimeout(): void;

  private releaseEngine(): void {
    this.engine?.dispose();
    this.engine = null;
    this.patch({ media: initialMediaState });
  }

  private handleVisibilityChange = (visibility: AppVisibility) => {
    this.engine?.setBackgrounded(visibility === 'background');
    if (visibility === 'foreground' && this.state.permission) {
      this.deps.permissions.hasCallPermissions().then(granted => {
        if (granted && !this.isDisposed) {
          this.patch({ permission: null });
        }
      });
    }
  };

  private handleNetworkChange = (snapshot: NetworkSnapshot) => {
    const wasConnected = this.state.network.isConnected;
    this.patch({ network: snapshot });
    if (snapshot.isConnected && !wasConnected) {
      this.onNetworkRestored();
    }
  };
}
