import { PROTOCOL_VERSION } from '../config/constants';

export type JoinRejectReason = 'room-mismatch' | 'busy' | 'version-mismatch';
export type CallRejectReason = 'declined' | 'busy' | 'permissions' | 'timeout';
export type HangupReason = 'user' | 'connection-lost' | 'error';

export interface IceCandidatePayload {
  candidate: string;
  sdpMid: string | null;
  sdpMLineIndex: number | null;
}

export type SignalMessage =
  | {
      type: 'join';
      version: number;
      roomId: string;
      peerId: string;
      peerName: string;
      resumeCallId: string | null;
    }
  | { type: 'join-ack'; hostName: string; resumedCallId: string | null }
  | { type: 'join-nack'; reason: JoinRejectReason }
  | { type: 'leave' }
  | { type: 'call-request'; callId: string }
  | { type: 'call-cancel'; callId: string }
  | { type: 'call-accept'; callId: string }
  | { type: 'call-reject'; callId: string; reason: CallRejectReason }
  | { type: 'offer'; callId: string; sdp: string; iceRestart: boolean }
  | { type: 'answer'; callId: string; sdp: string }
  | { type: 'ice-candidate'; callId: string; candidate: IceCandidatePayload }
  | { type: 'media-state'; callId: string; audio: boolean; video: boolean }
  | { type: 'hangup'; callId: string; reason: HangupReason };

export type SignalType = SignalMessage['type'];
export type MessageOf<T extends SignalType> = Extract<
  SignalMessage,
  { type: T }
>;

type Json = Record<string, unknown>;
type Validator = (m: Json) => boolean;

const isString = (v: unknown): v is string => typeof v === 'string';
const isNonEmpty = (v: unknown): v is string => isString(v) && v.length > 0;
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isNullableString = (v: unknown) => v === null || isString(v);
const isNullableNumber = (v: unknown) => v === null || typeof v === 'number';
const oneOf =
  <T extends string>(...values: T[]) =>
  (v: unknown): v is T =>
    isString(v) && (values as string[]).includes(v);

const hasCallId: Validator = m => isNonEmpty(m.callId);

const isCandidate = (v: unknown): boolean => {
  if (typeof v !== 'object' || v === null) {
    return false;
  }
  const c = v as Json;
  return (
    isString(c.candidate) &&
    isNullableString(c.sdpMid) &&
    isNullableNumber(c.sdpMLineIndex)
  );
};

// Inbound frames come from the network, so every field is checked before it reaches app logic.
const validators: Record<SignalType, Validator> = {
  join: m =>
    typeof m.version === 'number' &&
    isNonEmpty(m.roomId) &&
    isNonEmpty(m.peerId) &&
    isString(m.peerName) &&
    isNullableString(m.resumeCallId),
  'join-ack': m => isString(m.hostName) && isNullableString(m.resumedCallId),
  'join-nack': m =>
    oneOf('room-mismatch', 'busy', 'version-mismatch')(m.reason),
  leave: () => true,
  'call-request': hasCallId,
  'call-cancel': hasCallId,
  'call-accept': hasCallId,
  'call-reject': m =>
    hasCallId(m) &&
    oneOf('declined', 'busy', 'permissions', 'timeout')(m.reason),
  offer: m => hasCallId(m) && isNonEmpty(m.sdp) && isBool(m.iceRestart),
  answer: m => hasCallId(m) && isNonEmpty(m.sdp),
  'ice-candidate': m => hasCallId(m) && isCandidate(m.candidate),
  'media-state': m => hasCallId(m) && isBool(m.audio) && isBool(m.video),
  hangup: m =>
    hasCallId(m) && oneOf('user', 'connection-lost', 'error')(m.reason),
};

export function encodeMessage(message: SignalMessage): string {
  return JSON.stringify(message);
}

export function decodeMessage(raw: string): SignalMessage | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }
  const candidate = parsed as Json;
  const validate = isString(candidate.type)
    ? validators[candidate.type as SignalType]
    : undefined;
  return validate?.(candidate) ? (candidate as unknown as SignalMessage) : null;
}

export function isCompatibleVersion(version: number): boolean {
  return version === PROTOCOL_VERSION;
}
