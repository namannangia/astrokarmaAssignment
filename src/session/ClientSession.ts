import {
  CALL,
  PROTOCOL_VERSION,
  RECONNECT,
  SIGNALING,
} from '../config/constants';
import { ExponentialBackoff } from '../core/backoff';
import { isCallLive, canStartCall } from '../core/callMachine';
import { describeError } from '../core/errors';
import { createId } from '../core/ids';
import type {
  JoinRejectReason,
  MessageOf,
  SignalMessage,
} from '../core/protocol';
import type { LinkState } from '../media/MediaFactory';
import type { Dependencies } from '../services/container';
import type { DiscoveredHost } from '../services/contracts';
import { BaseSession } from './BaseSession';

export interface HostTarget {
  host: string;
  port: number;
  roomId: string;
}

export class JoinRejectedError extends Error {
  constructor(readonly reason: JoinRejectReason) {
    super(`Host rejected join: ${reason}`);
    this.name = 'JoinRejectedError';
  }
}

interface PendingJoin {
  connectionId: string;
  resolve(ack: MessageOf<'join-ack'>): void;
  reject(error: Error): void;
}

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

export function validateTarget(target: HostTarget): string | null {
  if (!IPV4.test(target.host.trim())) {
    return 'Enter a valid IPv4 address, e.g. 192.168.1.20';
  }
  if (
    !Number.isInteger(target.port) ||
    target.port < 1 ||
    target.port > 65535
  ) {
    return 'Port must be between 1 and 65535';
  }
  if (!/^[A-Z0-9]{6}$/.test(target.roomId.trim().toUpperCase())) {
    return 'Room ID is the 6-character code shown on the host';
  }
  return null;
}

export class ClientSession extends BaseSession {
  private readonly peerId = createId();
  private connectionId: string | null = null;
  private target: HostTarget | null = null;
  private pendingJoin: PendingJoin | null = null;
  private userDisconnected = true;
  private reconnectInFlight = false;
  private cancelRetryTimer: (() => void) | null = null;
  private readonly backoff = new ExponentialBackoff(RECONNECT);

  constructor(deps: Dependencies) {
    super('client', deps);
  }

  async init(): Promise<void> {
    await super.init();
    this.disposables.add(
      this.deps.discovery.onResolved(this.handleHostResolved),
    );
    this.disposables.add(this.deps.discovery.onLost(this.handleHostLost));
    this.disposables.add(
      this.deps.discovery.onError((op, code) =>
        this.deps.logger.warn(`NSD ${op} error ${code}`),
      ),
    );
    await this.deps.discovery.startBrowsing().catch(error => {
      this.deps.logger.warn('NSD browse failed', error);
    });
    this.disposables.add(() => {
      this.deps.discovery.stopBrowsing().catch(() => undefined);
    });
  }

  async connect(target: HostTarget): Promise<void> {
    const { status } = this.state.link;
    if (
      status === 'connecting' ||
      status === 'connected' ||
      status === 'reconnecting'
    ) {
      return;
    }
    const error = validateTarget(target);
    if (error) {
      this.patchLink({ status: 'failed', error });
      return;
    }
    this.target = {
      ...target,
      host: target.host.trim(),
      roomId: target.roomId.trim().toUpperCase(),
    };
    this.userDisconnected = false;
    this.backoff.reset();
    this.patchLink({ status: 'connecting', error: null, reconnectAttempt: 0 });
    this.requestPermissions().catch(() => undefined);
    try {
      await this.openSignaling(this.target);
      this.patchLink({ status: 'connected' });
    } catch (failure) {
      this.closeConnection();
      this.patchLink({ status: 'failed', error: describeJoinFailure(failure) });
    }
  }

  disconnect(): void {
    this.userDisconnected = true;
    this.clearRetryTimer();
    this.endCall();
    this.sendToPeer({ type: 'leave' });
    this.closeConnection();
    this.target = null;
    this.patch({ peer: null });
    this.patchLink({ status: 'idle', error: null, reconnectAttempt: 0 });
  }

  async startVideoCall(): Promise<void> {
    if (
      this.state.link.status !== 'connected' ||
      !canStartCall(this.state.call)
    ) {
      return;
    }
    if (!(await this.requestPermissions())) {
      return;
    }
    const callId = createId();
    if (!this.transition({ type: 'DIAL', callId })) {
      return;
    }
    // Local preview starts while ringing, so the caller sees themselves immediately.
    const engine = await this.startEngine(callId);
    if (!engine || this.state.call.callId !== callId) {
      return;
    }
    this.sendToPeer({ type: 'call-request', callId });
  }

  cancelCall(): void {
    const { call } = this.state;
    if (call.phase !== 'outgoing' || !call.callId) {
      return;
    }
    this.sendToPeer({ type: 'call-cancel', callId: call.callId });
    this.transition({ type: 'END', reason: 'cancelled' });
  }

  protected sendToPeer(message: SignalMessage): boolean {
    if (!this.connectionId) {
      return false;
    }
    this.deps.signaling.send(this.connectionId, message);
    return true;
  }

  protected onTransportOpened(): void {}

  protected onTransportMessage(
    connectionId: string,
    message: SignalMessage,
  ): void {
    if (connectionId !== this.connectionId) {
      return;
    }
    switch (message.type) {
      case 'join-ack':
        this.pendingJoin?.resolve(message);
        break;
      case 'join-nack':
        this.pendingJoin?.reject(new JoinRejectedError(message.reason));
        break;
      case 'leave':
        this.handleHostLeft();
        break;
      case 'call-accept':
        this.handleCallAccepted(message.callId);
        break;
      case 'call-reject':
        if (message.callId === this.state.call.callId) {
          this.transition({
            type: 'END',
            reason: mapRejectReason(message.reason),
          });
        }
        break;
      default:
        this.handleCallSignal(message);
    }
  }

  protected onTransportClosed(connectionId: string, reason: string): void {
    if (connectionId !== this.connectionId) {
      return;
    }
    this.deps.logger.warn(`Signaling closed: ${reason}`);
    this.connectionId = null;
    this.pendingJoin?.reject(new Error(`Connection closed (${reason})`));
    if (this.userDisconnected) {
      return;
    }
    if (this.state.call.phase === 'outgoing') {
      this.transition({ type: 'END', reason: 'connection-lost' });
    }
    this.transition({ type: 'MEDIA_INTERRUPTED' });
    this.scheduleReconnect();
  }

  // The offerer owns ICE restarts; the host only answers them.
  protected onMediaLinkState(state: LinkState): void {
    if (
      state === 'failed' &&
      this.connectionId &&
      isCallLive(this.state.call)
    ) {
      setTimeout(() => {
        if (
          this.engine &&
          this.connectionId &&
          this.state.call.phase === 'reconnecting'
        ) {
          this.engine.sendOffer(true);
        }
      }, CALL.iceFailureRestartDelayMs);
    }
  }

  protected onRingTimeout(): void {
    const { call } = this.state;
    if (call.phase === 'outgoing' && call.callId) {
      this.sendToPeer({ type: 'call-cancel', callId: call.callId });
      this.transition({ type: 'END', reason: 'no-answer' });
    }
  }

  protected onNetworkRestored(): void {
    if (this.state.link.status === 'reconnecting' && !this.reconnectInFlight) {
      this.clearRetryTimer();
      this.attemptReconnect();
    }
  }

  protected onDispose(): void {
    this.userDisconnected = true;
    this.clearRetryTimer();
    this.sendToPeer({ type: 'leave' });
    this.closeConnection();
  }

  private async openSignaling(target: HostTarget): Promise<string | null> {
    const connectionId = await this.deps.signaling.connect(
      target.host,
      target.port,
      SIGNALING.connectTimeoutMs,
    );
    if (this.isDisposed || this.userDisconnected) {
      this.deps.signaling.close(connectionId);
      throw new Error('Session closed');
    }
    this.connectionId = connectionId;
    const ack = await this.awaitJoin(connectionId, target.roomId);
    this.patch({ peer: { name: ack.hostName, address: target.host } });
    return ack.resumedCallId;
  }

  private awaitJoin(
    connectionId: string,
    roomId: string,
  ): Promise<MessageOf<'join-ack'>> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => settle(() => reject(new Error('Host did not respond to join'))),
        SIGNALING.joinTimeoutMs,
      );
      const settle = (fn: () => void) => {
        clearTimeout(timer);
        if (this.pendingJoin?.connectionId === connectionId) {
          this.pendingJoin = null;
        }
        fn();
      };
      this.pendingJoin = {
        connectionId,
        resolve: ack => settle(() => resolve(ack)),
        reject: error => settle(() => reject(error)),
      };
      const { call } = this.state;
      this.sendToPeer({
        type: 'join',
        version: PROTOCOL_VERSION,
        roomId,
        peerId: this.peerId,
        peerName: this.state.deviceName,
        resumeCallId: isCallLive(call) ? call.callId : null,
      });
    });
  }

  private scheduleReconnect(): void {
    const delay = this.backoff.nextDelay();
    if (delay === null) {
      this.giveUpReconnecting('Could not reach the host');
      return;
    }
    this.patchLink({
      status: 'reconnecting',
      error: null,
      reconnectAttempt: this.backoff.attempts,
    });
    this.clearRetryTimer();
    const timer = setTimeout(() => {
      this.cancelRetryTimer = null;
      this.attemptReconnect();
    }, delay);
    this.cancelRetryTimer = () => clearTimeout(timer);
  }

  private async attemptReconnect(): Promise<void> {
    if (
      this.reconnectInFlight ||
      this.userDisconnected ||
      this.isDisposed ||
      !this.target
    ) {
      return;
    }
    this.reconnectInFlight = true;
    try {
      const resumedCallId = await this.openSignaling(
        this.resolveCurrentTarget(this.target),
      );
      this.backoff.reset();
      this.patchLink({ status: 'connected', error: null, reconnectAttempt: 0 });
      this.resumeCall(resumedCallId);
    } catch (error) {
      this.closeConnection();
      if (error instanceof JoinRejectedError) {
        this.giveUpReconnecting(describeJoinFailure(error));
      } else if (!this.userDisconnected && !this.isDisposed) {
        this.scheduleReconnect();
      }
    } finally {
      this.reconnectInFlight = false;
    }
  }

  private resumeCall(resumedCallId: string | null): void {
    const { call } = this.state;
    if (!isCallLive(call)) {
      return;
    }
    if (resumedCallId && resumedCallId === call.callId && this.engine) {
      this.engine.sendOffer(true);
    } else {
      this.transition({ type: 'END', reason: 'connection-lost' });
    }
  }

  // The host's DHCP lease may change after a Wi-Fi drop; NSD tells us its new address.
  private resolveCurrentTarget(target: HostTarget): HostTarget {
    const rediscovered = this.state.discoveredHosts.find(
      h => h.roomId === target.roomId,
    );
    if (rediscovered) {
      this.target = {
        host: rediscovered.host,
        port: rediscovered.port,
        roomId: target.roomId,
      };
    }
    return this.target ?? target;
  }

  private giveUpReconnecting(error: string): void {
    this.clearRetryTimer();
    this.endCallLocally('connection-lost', false);
    this.patch({ peer: null });
    this.patchLink({ status: 'failed', error, reconnectAttempt: 0 });
  }

  private handleCallAccepted(callId: string): void {
    if (
      callId !== this.state.call.callId ||
      !this.transition({ type: 'ACCEPT' })
    ) {
      return;
    }
    if (!this.engine) {
      this.endCallLocally('error', true);
      return;
    }
    this.engine.openPeerLink();
    this.engine.sendOffer(false);
  }

  private handleHostLeft(): void {
    this.userDisconnected = true;
    this.endCallLocally('remote-hangup', false);
    this.closeConnection();
    this.patch({ peer: null });
    this.patchLink({ status: 'failed', error: 'The host stopped hosting' });
  }

  private closeConnection(): void {
    if (this.connectionId) {
      this.deps.signaling.close(this.connectionId);
    }
    this.connectionId = null;
  }

  private clearRetryTimer(): void {
    this.cancelRetryTimer?.();
    this.cancelRetryTimer = null;
  }

  private handleHostResolved = (host: DiscoveredHost) => {
    if (host.protocolVersion !== PROTOCOL_VERSION) {
      return;
    }
    this.store.update(state => ({
      ...state,
      discoveredHosts: [
        ...state.discoveredHosts.filter(
          h => h.serviceName !== host.serviceName,
        ),
        host,
      ],
    }));
  };

  private handleHostLost = (serviceName: string) => {
    this.store.update(state => ({
      ...state,
      discoveredHosts: state.discoveredHosts.filter(
        h => h.serviceName !== serviceName,
      ),
    }));
  };
}

function mapRejectReason(reason: MessageOf<'call-reject'>['reason']) {
  switch (reason) {
    case 'busy':
      return 'busy' as const;
    case 'permissions':
      return 'permissions' as const;
    case 'timeout':
      return 'no-answer' as const;
    default:
      return 'rejected' as const;
  }
}

function describeJoinFailure(error: unknown): string {
  if (error instanceof JoinRejectedError) {
    switch (error.reason) {
      case 'room-mismatch':
        return 'Wrong room ID for this host';
      case 'busy':
        return 'Host is already connected to another device';
      case 'version-mismatch':
        return 'Host is running an incompatible app version';
    }
  }
  return describeError(error);
}
