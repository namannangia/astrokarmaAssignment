import { AndroidPermissionService } from './AndroidPermissionService';
import type {
  AppLifecycle,
  AudioSession,
  CallKeepAlive,
  Logger,
  NetworkService,
  PermissionService,
  ServiceDiscovery,
  SignalingTransport,
} from './contracts';
import { createLogger } from './logger';
import { NativeAudioSession } from './NativeAudioSession';
import { NativeCallKeepAlive } from './NativeCallKeepAlive';
import { NativeNetworkService } from './NativeNetworkService';
import { NativeServiceDiscovery } from './NativeServiceDiscovery';
import { NativeSignalingTransport } from './NativeSignalingTransport';
import { ReactNativeAppLifecycle } from './ReactNativeAppLifecycle';
import { WebRtcMediaFactory, type MediaFactory } from '../media/MediaFactory';

export interface Dependencies {
  signaling: SignalingTransport;
  discovery: ServiceDiscovery;
  network: NetworkService;
  audio: AudioSession;
  keepAlive: CallKeepAlive;
  permissions: PermissionService;
  lifecycle: AppLifecycle;
  media: MediaFactory;
  logger: Logger;
}

// Composition root: the only place concrete native implementations are chosen.
export function createPermissionDependencies(): Pick<
  Dependencies,
  'permissions' | 'lifecycle'
> {
  return {
    permissions: new AndroidPermissionService(),
    lifecycle: new ReactNativeAppLifecycle(),
  };
}

export function createDependencies(scope: string): Dependencies {
  const logger = createLogger(scope);
  return {
    signaling: new NativeSignalingTransport(logger),
    discovery: new NativeServiceDiscovery(),
    network: new NativeNetworkService(),
    audio: new NativeAudioSession(),
    keepAlive: new NativeCallKeepAlive(),
    permissions: new AndroidPermissionService(),
    lifecycle: new ReactNativeAppLifecycle(),
    media: new WebRtcMediaFactory(),
    logger,
  };
}
