import React from 'react';
import { isCallLive } from '../../core/callMachine';
import { HostSession } from '../../session/HostSession';
import { createDependencies } from '../../services/container';
import { useAndroidBack } from '../hooks/useAndroidBack';
import { useSession, useSessionState } from '../hooks/useSession';
import { CallScreen } from './CallScreen';
import { HostLobbyScreen } from './HostLobbyScreen';
import { IncomingCallScreen } from './IncomingCallScreen';

export function HostRoot({ onExit }: { onExit: () => void }) {
  const session = useSession(() => new HostSession(createDependencies('Host')));
  return session ? <HostFlow session={session} onExit={onExit} /> : null;
}

function HostFlow({
  session,
  onExit,
}: {
  session: HostSession;
  onExit: () => void;
}) {
  const state = useSessionState(session);
  const { call, peer } = state;
  const inCall = isCallLive(call);

  useAndroidBack(() => {
    if (!inCall) {
      onExit();
    }
    return true;
  });

  if (call.phase === 'incoming') {
    return (
      <IncomingCallScreen
        callerName={peer?.name ?? 'Unknown device'}
        onAccept={() => session.acceptCall()}
        onReject={() => session.rejectCall()}
      />
    );
  }
  if (inCall) {
    return (
      <CallScreen
        session={session}
        state={state}
        onHangup={() => session.endCall()}
      />
    );
  }
  return <HostLobbyScreen session={session} state={state} onBack={onExit} />;
}
