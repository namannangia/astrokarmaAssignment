import {
  RTCIceCandidate,
  RTCPeerConnection,
  RTCSessionDescription,
  type MediaStream,
} from 'react-native-webrtc';
import { RTC_CONFIGURATION } from '../config/constants';
import type { IceCandidatePayload } from '../core/protocol';
import type { LinkState, PeerLink, PeerLinkEvents } from './MediaFactory';

const ICE_STATE_MAP: Record<string, LinkState | undefined> = {
  checking: 'connecting',
  connected: 'connected',
  completed: 'connected',
  disconnected: 'disconnected',
  failed: 'failed',
  closed: 'closed',
};

export class WebRtcPeerLink implements PeerLink {
  private readonly pc: RTCPeerConnection;
  // Candidates can arrive before the remote description; applying them early throws.
  private pendingCandidates: IceCandidatePayload[] = [];
  private closed = false;

  constructor(
    localStream: MediaStream,
    private readonly events: PeerLinkEvents,
  ) {
    this.pc = new RTCPeerConnection({ ...RTC_CONFIGURATION, iceServers: [] });
    localStream
      .getTracks()
      .forEach(track => this.pc.addTrack(track, localStream));
    this.pc.addEventListener('icecandidate', this.handleIceCandidate);
    this.pc.addEventListener('track', this.handleTrack);
    this.pc.addEventListener('iceconnectionstatechange', this.handleIceState);
  }

  get isStable(): boolean {
    return this.pc.signalingState === 'stable';
  }

  async createOffer(iceRestart: boolean): Promise<string> {
    const offer = await this.pc.createOffer({ iceRestart });
    await this.pc.setLocalDescription(offer);
    return this.requireLocalSdp();
  }

  async acceptOffer(sdp: string): Promise<string> {
    await this.pc.setRemoteDescription(
      new RTCSessionDescription({ type: 'offer', sdp }),
    );
    await this.flushPendingCandidates();
    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);
    return this.requireLocalSdp();
  }

  async acceptAnswer(sdp: string): Promise<void> {
    await this.pc.setRemoteDescription(
      new RTCSessionDescription({ type: 'answer', sdp }),
    );
    await this.flushPendingCandidates();
  }

  async addRemoteCandidate(candidate: IceCandidatePayload): Promise<void> {
    if (!this.pc.remoteDescription) {
      this.pendingCandidates.push(candidate);
      return;
    }
    await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
  }

  close(): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.pc.removeEventListener('icecandidate', this.handleIceCandidate);
    this.pc.removeEventListener('track', this.handleTrack);
    this.pc.removeEventListener(
      'iceconnectionstatechange',
      this.handleIceState,
    );
    this.pendingCandidates = [];
    this.pc.close();
  }

  private requireLocalSdp(): string {
    const sdp = this.pc.localDescription?.sdp;
    if (!sdp) {
      throw new Error('Local description missing after negotiation');
    }
    return sdp;
  }

  private async flushPendingCandidates(): Promise<void> {
    const queued = this.pendingCandidates;
    this.pendingCandidates = [];
    for (const candidate of queued) {
      await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
    }
  }

  private handleIceCandidate = (event: {
    candidate: RTCIceCandidate | null;
  }) => {
    if (!event.candidate || this.closed) {
      return;
    }
    this.events.onLocalCandidate({
      candidate: event.candidate.candidate,
      sdpMid: event.candidate.sdpMid ?? null,
      sdpMLineIndex: event.candidate.sdpMLineIndex ?? null,
    });
  };

  private handleTrack = (event: { streams: MediaStream[] }) => {
    const [stream] = event.streams;
    if (stream && !this.closed) {
      this.events.onRemoteStream(stream.toURL());
    }
  };

  private handleIceState = () => {
    const state = ICE_STATE_MAP[this.pc.iceConnectionState];
    if (state && !this.closed) {
      this.events.onStateChange(state);
    }
  };
}
