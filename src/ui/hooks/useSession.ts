import { useEffect, useState, useSyncExternalStore } from 'react';
import type { BaseSession } from '../../session/BaseSession';
import type { SessionState } from '../../session/types';

// Created inside an effect so StrictMode's mount/unmount/mount cycle disposes the first instance.
export function useSession<T extends BaseSession>(factory: () => T): T | null {
  const [session, setSession] = useState<T | null>(null);

  useEffect(() => {
    const instance = factory();
    setSession(instance);
    instance
      .init()
      .catch(error => console.error('[useSession] init failed', error));
    return () => instance.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return session;
}

export function useSessionState(session: BaseSession): SessionState {
  return useSyncExternalStore(session.store.subscribe, session.store.getState);
}
