import type { IceCandidatePayload } from '../core/protocol';
import { WebRtcLocalMedia } from './WebRtcLocalMedia';
import { WebRtcPeerLink } from './WebRtcPeerLink';

export type CameraFacing = 'front' | 'back';
export type LinkState =
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'failed'
  | 'closed';

export interface LocalMedia {
  readonly streamUrl: string;
  readonly facing: CameraFacing;
  setAudioEnabled(enabled: boolean): void;
  setVideoEnabled(enabled: boolean): void;
  switchCamera(): Promise<CameraFacing>;
  release(): void;
}

export interface PeerLinkEvents {
  onLocalCandidate(candidate: IceCandidatePayload): void;
  onRemoteStream(streamUrl: string | null): void;
  onStateChange(state: LinkState): void;
}

export interface PeerLink {
  readonly isStable: boolean;
  createOffer(iceRestart: boolean): Promise<string>;
  acceptOffer(sdp: string): Promise<string>;
  acceptAnswer(sdp: string): Promise<void>;
  addRemoteCandidate(candidate: IceCandidatePayload): Promise<void>;
  close(): void;
}

export interface MediaFactory {
  openLocalMedia(facing: CameraFacing): Promise<LocalMedia>;
  createPeerLink(local: LocalMedia, events: PeerLinkEvents): PeerLink;
}

export class WebRtcMediaFactory implements MediaFactory {
  openLocalMedia(facing: CameraFacing): Promise<LocalMedia> {
    return WebRtcLocalMedia.open(facing);
  }

  createPeerLink(local: LocalMedia, events: PeerLinkEvents): PeerLink {
    if (!(local instanceof WebRtcLocalMedia)) {
      throw new Error('WebRtcPeerLink requires WebRtcLocalMedia');
    }
    return new WebRtcPeerLink(local.stream, events);
  }
}
