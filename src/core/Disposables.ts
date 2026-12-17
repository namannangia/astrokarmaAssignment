export type Disposer = () => void;

interface Removable {
  remove(): void;
}

// Collects every listener/timer a component registers so teardown cannot miss one.
export class Disposables {
  private disposers: Disposer[] = [];
  private disposed = false;

  add(disposer: Disposer | Removable): void {
    const fn =
      typeof disposer === 'function' ? disposer : () => disposer.remove();
    if (this.disposed) {
      fn();
      return;
    }
    this.disposers.push(fn);
  }

  setTimeout(callback: () => void, ms: number): Disposer {
    const handle = setTimeout(callback, ms);
    const clear = () => clearTimeout(handle);
    this.add(clear);
    return clear;
  }

  disposeAll(): void {
    const pending = this.disposers.reverse();
    this.disposers = [];
    for (const dispose of pending) {
      try {
        dispose();
      } catch (error) {
        console.warn('[Disposables] disposer failed', error);
      }
    }
  }

  dispose(): void {
    this.disposeAll();
    this.disposed = true;
  }
}
