import type { CallState } from '../core/callMachine';
import { initialCallState } from '../core/callMachine';
import type { CameraFacing } from '../media/MediaFactory';
import type {
  AudioRoute,
  DiscoveredHost,
  NetworkSnapshot,
  PermissionResult,
} from '../services/contracts';

export type Role = 'host' | 'client';

export type LinkStatus =
  | 'idle'
  | 'starting'
  | 'listening'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'failed';

export interface RoomInfo {
  roomId: string;
  ipAddress: string | null;
  port: number;
  serviceName: string | null;
}

export interface PeerInfo {
  name: string;
  address: string;
}

export interface MediaUiState {
  localStreamUrl: string | null;
  remoteStreamUrl: string | null;
  micEnabled: boolean;
  cameraEnabled: boolean;
  speakerOn: boolean;
  facing: CameraFacing;
  audioRoute: AudioRoute | null;
  audioInterrupted: boolean;
  videoPausedInBackground: boolean;
  remoteAudioEnabled: boolean;
  remoteVideoEnabled: boolean;
}

export interface SessionState {
  role: Role;
  deviceName: string;
  link: { status: LinkStatus; error: string | null; reconnectAttempt: number };
  room: RoomInfo | null;
  peer: PeerInfo | null;
  call: CallState;
  media: MediaUiState;
  permission: PermissionResult | null;
  network: NetworkSnapshot;
  discoveredHosts: DiscoveredHost[];
}

export const initialMediaState: MediaUiState = {
  localStreamUrl: null,
  remoteStreamUrl: null,
  micEnabled: true,
  cameraEnabled: true,
  speakerOn: true,
  facing: 'front',
  audioRoute: null,
  audioInterrupted: false,
  videoPausedInBackground: false,
  remoteAudioEnabled: true,
  remoteVideoEnabled: true,
};

export function createInitialState(
  role: Role,
  deviceName: string,
): SessionState {
  return {
    role,
    deviceName,
    link: { status: 'idle', error: null, reconnectAttempt: 0 },
    room: null,
    peer: null,
    call: initialCallState,
    media: initialMediaState,
    permission: null,
    network: { isConnected: false, ipAddress: null, interfaceName: null },
    discoveredHosts: [],
  };
}
