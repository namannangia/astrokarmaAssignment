export type CallPhase =
  | 'idle'
  | 'outgoing'
  | 'incoming'
  | 'connecting'
  | 'active'
  | 'reconnecting'
  | 'ended';

export type CallEndReason =
  | 'local-hangup'
  | 'remote-hangup'
  | 'rejected'
  | 'cancelled'
  | 'no-answer'
  | 'busy'
  | 'permissions'
  | 'connection-lost'
  | 'error';

export interface CallState {
  phase: CallPhase;
  callId: string | null;
  endReason: CallEndReason | null;
}

export type CallEvent =
  | { type: 'DIAL'; callId: string }
  | { type: 'RING'; callId: string }
  | { type: 'ACCEPT' }
  | { type: 'MEDIA_CONNECTED' }
  | { type: 'MEDIA_INTERRUPTED' }
  | { type: 'END'; reason: CallEndReason }
  | { type: 'RESET' };

export const initialCallState: CallState = {
  phase: 'idle',
  callId: null,
  endReason: null,
};

type Transition = (state: CallState, event: CallEvent) => CallState | null;

const LIVE_PHASES: readonly CallPhase[] = [
  'outgoing',
  'incoming',
  'connecting',
  'active',
  'reconnecting',
];

// Each handler returns the next state, or null for "not allowed from here".
const transitions: Record<CallEvent['type'], Transition> = {
  DIAL: (s, e) =>
    e.type === 'DIAL' && canStartCall(s)
      ? { phase: 'outgoing', callId: e.callId, endReason: null }
      : null,
  RING: (s, e) =>
    e.type === 'RING' && canStartCall(s)
      ? { phase: 'incoming', callId: e.callId, endReason: null }
      : null,
  ACCEPT: s =>
    s.phase === 'incoming' || s.phase === 'outgoing'
      ? { ...s, phase: 'connecting' }
      : null,
  MEDIA_CONNECTED: s =>
    s.phase === 'connecting' || s.phase === 'reconnecting'
      ? { ...s, phase: 'active' }
      : null,
  MEDIA_INTERRUPTED: s =>
    s.phase === 'active' || s.phase === 'connecting'
      ? { ...s, phase: 'reconnecting' }
      : null,
  END: (s, e) =>
    e.type === 'END' && isCallLive(s)
      ? { ...s, phase: 'ended', endReason: e.reason }
      : null,
  RESET: s => (s.phase === 'ended' ? initialCallState : null),
};

export function isCallLive(state: CallState): boolean {
  return LIVE_PHASES.includes(state.phase);
}

export function canStartCall(state: CallState): boolean {
  return state.phase === 'idle' || state.phase === 'ended';
}

// Pure and total: an invalid event returns the same object, so callers can detect a no-op with ===.
export function reduceCall(state: CallState, event: CallEvent): CallState {
  return transitions[event.type](state, event) ?? state;
}
