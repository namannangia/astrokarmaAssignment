import type { CallEndReason, CallPhase } from '../core/callMachine';
import type { LinkStatus } from '../session/types';
import { colors } from './theme';

export const LINK_LABEL: Record<LinkStatus, string> = {
  idle: 'Not connected',
  starting: 'Starting server…',
  listening: 'Waiting for a client',
  connecting: 'Connecting…',
  connected: 'Connected',
  reconnecting: 'Reconnecting…',
  failed: 'Connection failed',
};

export const LINK_COLOR: Record<LinkStatus, string> = {
  idle: colors.textMuted,
  starting: colors.warning,
  listening: colors.primary,
  connecting: colors.warning,
  connected: colors.success,
  reconnecting: colors.warning,
  failed: colors.danger,
};

export const END_REASON_LABEL: Record<CallEndReason, string> = {
  'local-hangup': 'Call ended',
  'remote-hangup': 'The other side ended the call',
  rejected: 'Call declined',
  cancelled: 'Call cancelled',
  'no-answer': 'No answer',
  busy: 'The other side is busy',
  permissions: 'Camera/microphone permission missing',
  'connection-lost': 'Call dropped: connection lost',
  error: 'Call failed',
};

export const CALL_PHASE_LABEL: Partial<Record<CallPhase, string>> = {
  outgoing: 'Ringing…',
  connecting: 'Connecting media…',
  reconnecting: 'Reconnecting…',
};
