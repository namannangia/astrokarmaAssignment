export const PROTOCOL_VERSION = 1;

export const SIGNALING = {
  defaultPort: 8888,
  connectTimeoutMs: 5_000,
  joinTimeoutMs: 5_000,
} as const;

export const RECONNECT = {
  initialDelayMs: 500,
  maxDelayMs: 4_000,
  maxAttempts: 10,
  hostGracePeriodMs: 30_000,
} as const;

export const CALL = {
  ringTimeoutMs: 30_000,
  mediaConnectTimeoutMs: 20_000,
  iceFailureRestartDelayMs: 1_500,
} as const;

// Host candidates only: both devices share a LAN, so no STUN/TURN is needed (see docs/LIMITATIONS.md).
export const RTC_CONFIGURATION = {
  iceServers: [],
  bundlePolicy: 'max-bundle',
  rtcpMuxPolicy: 'require',
} as const;

export const VIDEO_CONSTRAINTS = {
  width: 1280,
  height: 720,
  frameRate: 30,
} as const;
