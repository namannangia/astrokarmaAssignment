import { AppState, type AppStateStatus } from 'react-native';
import type { AppLifecycle, AppVisibility, Subscription } from './contracts';

const toVisibility = (
  status: AppStateStatus | string | null | undefined,
): AppVisibility => (status === 'active' ? 'foreground' : 'background');

export class ReactNativeAppLifecycle implements AppLifecycle {
  current(): AppVisibility {
    return toVisibility(AppState.currentState);
  }

  onChange(handler: (visibility: AppVisibility) => void): Subscription {
    let last = this.current();
    return AppState.addEventListener('change', status => {
      const next = toVisibility(status);
      if (next !== last) {
        last = next;
        handler(next);
      }
    });
  }
}
