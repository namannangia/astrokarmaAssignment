import { SIGNALING } from '../config/constants';
import { isCallLive } from '../core/callMachine';
import { describeError } from '../core/errors';
import {
  isCompatibleVersion,
  type MessageOf,
  type SignalMessage,
} from '../core/protocol';
import type { LinkState } from '../media/MediaFactory';
import type { Dependencies } from '../services/container';
import { BaseSession } from './BaseSession';

export class HostSession extends BaseSession {
  private peerConnectionId: string | null = null;
  private peerId: string | null = null;
  private readonly pendingJoins = new Map<string, () => void>();
  private readonly addresses = new Map<string, string>();
  private readonly replacedConnections = new Set<string>();

  constructor(deps: Dependencies) {
    super('host', deps);
  }

  async startHosting(): Promise<void> {
    const { status } = this.state.link;
    if (status !== 'idle' && status !== 'failed') {
      return;
    }
    this.patchLink({ status: 'starting', error: null });
    this.requestPermissions().catch(() => undefined);
    try {
      const server = await this.deps.signaling.startServer(
        SIGNALING.defaultPort,
      );
      this.patch({ room: { ...server, serviceName: null } });
      this.patchLink({ status: 'listening' });
      await this.advertise(server.port, server.roomId);
    } catch (error) {
      this.deps.logger.error('startHosting failed', error);
      this.patchLink({ status: 'failed', error: describeError(error) });
    }
  }

  async stopHosting(): Promise<void> {
    this.endCall();
    this.sendToPeer({ type: 'leave' });
    this.dropPeer();
    this.pendingJoins.forEach(cancel => cancel());
    this.pendingJoins.clear();
    await Promise.allSettled([
      this.deps.discovery.stopAdvertising(),
      this.deps.signaling.stopServer(),
    ]);
    this.patch({ room: null });
    this.patchLink({ status: 'idle', error: null, reconnectAttempt: 0 });
  }

  async acceptCall(): Promise<void> {
    const { call } = this.state;
    if (call.phase !== 'incoming' || !call.callId) {
      return;
    }
    const callId = call.callId;
    if (!(await this.requestPermissions())) {
      this.sendToPeer({ type: 'call-reject', callId, reason: 'permissions' });
      this.transition({ type: 'END', reason: 'permissions' });
      return;
    }
    if (!this.transition({ type: 'ACCEPT' })) {
      return;
    }
    const engine = await this.startEngine(callId);
    if (!engine) {
      this.sendToPeer({ type: 'hangup', callId, reason: 'error' });
      return;
    }
    // The peer link must exist before call-accept, because the offer arrives right after it.
    engine.openPeerLink();
    this.sendToPeer({ type: 'call-accept', callId });
  }

  rejectCall(): void {
    const { call } = this.state;
    if (call.phase !== 'incoming' || !call.callId) {
      return;
    }
    this.sendToPeer({
      type: 'call-reject',
      callId: call.callId,
      reason: 'declined',
    });
    this.transition({ type: 'END', reason: 'rejected' });
  }

  protected sendToPeer(message: SignalMessage): boolean {
    if (!this.peerConnectionId) {
      return false;
    }
    this.deps.signaling.send(this.peerConnectionId, message);
    return true;
  }

  protected onTransportOpened(
    connectionId: string,
    address: string,
    inbound: boolean,
  ): void {
    if (!inbound) {
      return;
    }
    this.deps.logger.info(`Inbound connection from ${address}`);
    this.addresses.set(connectionId, address);
    const timer = setTimeout(() => {
      this.pendingJoins.delete(connectionId);
      this.deps.signaling.close(connectionId);
    }, SIGNALING.joinTimeoutMs);
    this.pendingJoins.set(connectionId, () => clearTimeout(timer));
  }

  protected onTransportMessage(
    connectionId: string,
    message: SignalMessage,
  ): void {
    if (message.type === 'join') {
      this.handleJoin(connectionId, message);
      return;
    }
    if (connectionId !== this.peerConnectionId) {
      return;
    }
    switch (message.type) {
      case 'leave':
        this.endCallLocally('remote-hangup', false);
        this.dropPeer();
        break;
      case 'call-request':
        this.handleCallRequest(message.callId);
        break;
      case 'call-cancel':
        if (message.callId === this.state.call.callId) {
          this.transition({ type: 'END', reason: 'cancelled' });
        }
        break;
      default:
        this.handleCallSignal(message);
    }
  }

  protected onTransportClosed(connectionId: string, reason: string): void {
    this.pendingJoins.get(connectionId)?.();
    this.pendingJoins.delete(connectionId);
    this.addresses.delete(connectionId);
    if (
      this.replacedConnections.delete(connectionId) ||
      connectionId !== this.peerConnectionId
    ) {
      return;
    }
    this.deps.logger.warn(`Peer connection closed: ${reason}`);
    this.peerConnectionId = null;
    const { call } = this.state;
    if (call.phase === 'incoming') {
      this.transition({ type: 'END', reason: 'cancelled' });
    }
    if (isCallLive(this.state.call)) {
      // Keep the call and peer identity so a rejoin can resume it within the grace period.
      this.transition({ type: 'MEDIA_INTERRUPTED' });
      this.patchLink({ status: 'reconnecting', error: null });
    } else {
      this.dropPeer();
    }
  }

  protected onMediaLinkState(_state: LinkState): void {}

  protected onRingTimeout(): void {
    const { call } = this.state;
    if (call.phase === 'incoming' && call.callId) {
      this.sendToPeer({
        type: 'call-reject',
        callId: call.callId,
        reason: 'timeout',
      });
      this.transition({ type: 'END', reason: 'no-answer' });
    }
  }

  protected onDispose(): void {
    this.pendingJoins.forEach(cancel => cancel());
    this.pendingJoins.clear();
    this.sendToPeer({ type: 'leave' });
    this.deps.discovery.stopAdvertising().catch(() => undefined);
    this.deps.signaling.stopServer().catch(() => undefined);
  }

  private handleJoin(connectionId: string, message: MessageOf<'join'>): void {
    this.pendingJoins.get(connectionId)?.();
    this.pendingJoins.delete(connectionId);

    const reject = (reason: MessageOf<'join-nack'>['reason']) => {
      this.deps.signaling.send(connectionId, { type: 'join-nack', reason });
      this.deps.signaling.close(connectionId);
    };

    if (!isCompatibleVersion(message.version)) {
      return reject('version-mismatch');
    }
    if (message.roomId !== this.state.room?.roomId) {
      return reject('room-mismatch');
    }
    const isSamePeer = this.peerId === message.peerId;
    if (this.peerId && !isSamePeer) {
      return reject('busy');
    }
    // A rejoin from the same peer means its previous socket is dead even if we haven't noticed yet.
    if (
      isSamePeer &&
      this.peerConnectionId &&
      this.peerConnectionId !== connectionId
    ) {
      this.replacedConnections.add(this.peerConnectionId);
      this.deps.signaling.close(this.peerConnectionId);
    }

    this.peerConnectionId = connectionId;
    this.peerId = message.peerId;
    this.patch({
      peer: {
        name: message.peerName,
        address: this.addresses.get(connectionId) ?? '',
      },
    });
    this.patchLink({ status: 'connected', error: null });

    const { call } = this.state;
    const resumedCallId =
      isCallLive(call) && call.callId === message.resumeCallId
        ? call.callId
        : null;
    if (isCallLive(call) && !resumedCallId) {
      this.transition({ type: 'END', reason: 'connection-lost' });
    }
    this.sendToPeer({
      type: 'join-ack',
      hostName: this.state.deviceName,
      resumedCallId,
    });
  }

  private handleCallRequest(callId: string): void {
    if (!this.transition({ type: 'RING', callId })) {
      this.sendToPeer({ type: 'call-reject', callId, reason: 'busy' });
    }
  }

  private dropPeer(): void {
    if (this.peerConnectionId) {
      this.deps.signaling.close(this.peerConnectionId);
    }
    this.peerConnectionId = null;
    this.peerId = null;
    this.patch({ peer: null });
    if (this.state.room) {
      this.patchLink({ status: 'listening', error: null });
    }
  }

  private async advertise(port: number, roomId: string): Promise<void> {
    try {
      const serviceName = await this.deps.discovery.advertise(
        `${this.state.deviceName} (${roomId})`,
        port,
        roomId,
      );
      this.store.update(s =>
        s.room ? { ...s, room: { ...s.room, serviceName } } : s,
      );
    } catch (error) {
      // Discovery is a convenience; manual IP entry still works, so this is non-fatal.
      this.deps.logger.warn('NSD advertise failed', error);
    }
  }
}
