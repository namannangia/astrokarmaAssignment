type Listener = () => void;

// Minimal external store compatible with React's useSyncExternalStore.
export class Store<T extends object> {
  private listeners = new Set<Listener>();

  constructor(private state: T) {}

  getState = (): T => this.state;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  update(updater: (state: T) => T): void {
    const next = updater(this.state);
    if (next === this.state) {
      return;
    }
    this.state = next;
    this.listeners.forEach(listener => listener());
  }

  clear(): void {
    this.listeners.clear();
  }
}
