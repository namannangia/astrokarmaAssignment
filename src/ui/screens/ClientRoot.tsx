import React from 'react';
import { isCallLive } from '../../core/callMachine';
import { ClientSession } from '../../session/ClientSession';
import { createDependencies } from '../../services/container';
import { useAndroidBack } from '../hooks/useAndroidBack';
import { useSession, useSessionState } from '../hooks/useSession';
import { CallScreen } from './CallScreen';
import { ClientLobbyScreen } from './ClientLobbyScreen';

export function ClientRoot({ onExit }: { onExit: () => void }) {
  const session = useSession(
    () => new ClientSession(createDependencies('Client')),
  );
  return session ? <ClientFlow session={session} onExit={onExit} /> : null;
}

function ClientFlow({
  session,
  onExit,
}: {
  session: ClientSession;
  onExit: () => void;
}) {
  const state = useSessionState(session);
  const inCall = isCallLive(state.call);

  useAndroidBack(() => {
    if (!inCall) {
      onExit();
    }
    return true;
  });

  if (inCall) {
    const hangup = () =>
      state.call.phase === 'outgoing'
        ? session.cancelCall()
        : session.endCall();
    return <CallScreen session={session} state={state} onHangup={hangup} />;
  }
  return <ClientLobbyScreen session={session} state={state} onBack={onExit} />;
}
