import { Store } from '../core/Store';
import type {
  AppLifecycle,
  PermissionService,
  Subscription,
} from '../services/contracts';

export type PermissionGateStatus =
  | 'checking'
  | 'required'
  | 'requesting'
  | 'denied'
  | 'blocked'
  | 'granted';

export class PermissionGate {
  readonly store = new Store<{ status: PermissionGateStatus }>({
    status: 'checking',
  });
  private foreground: Subscription | null = null;
  private disposed = false;

  constructor(
    private readonly permissions: PermissionService,
    private readonly lifecycle: AppLifecycle,
  ) {}

  get status(): PermissionGateStatus {
    return this.store.getState().status;
  }

  async init(): Promise<void> {
    // Returning from system settings is the only way out of 'blocked'.
    this.foreground = this.lifecycle.onChange(visibility => {
      if (visibility === 'foreground' && this.status !== 'granted') {
        this.recheck().catch(() => undefined);
      }
    });
    const granted = await this.permissions
      .hasCallPermissions()
      .catch(() => false);
    this.setStatus(granted ? 'granted' : 'required');
  }

  async request(): Promise<void> {
    if (this.status === 'requesting' || this.status === 'granted') {
      return;
    }
    this.setStatus('requesting');
    try {
      this.setStatus(await this.permissions.requestCallPermissions());
    } catch {
      this.setStatus('denied');
    }
  }

  openSettings(): Promise<void> {
    return this.permissions.openSettings();
  }

  dispose(): void {
    this.disposed = true;
    this.foreground?.remove();
    this.foreground = null;
    this.store.clear();
  }

  private async recheck(): Promise<void> {
    if (await this.permissions.hasCallPermissions()) {
      this.setStatus('granted');
    }
  }

  private setStatus(status: PermissionGateStatus): void {
    if (this.disposed) {
      return;
    }
    this.store.update(state =>
      state.status === status ? state : { ...state, status },
    );
    if (status === 'granted') {
      this.foreground?.remove();
      this.foreground = null;
    }
  }
}
