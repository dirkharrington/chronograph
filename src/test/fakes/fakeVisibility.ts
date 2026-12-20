import type { VisibilitySource } from '../../platform/types';

export class FakeVisibility implements VisibilitySource {
  private visible = true;
  private readonly listeners = new Set<() => void>();
  isVisible(): boolean {
    return this.visible;
  }
  onWake(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  get listenerCount(): number {
    return this.listeners.size;
  }
  setVisible(visible: boolean): void {
    this.visible = visible;
  }
  /** Becomes visible and fires every wake listener. */
  wake(): void {
    this.visible = true;
    // Iterate a copy so a listener may unsubscribe while the wake is being delivered.
    for (const listener of [...this.listeners]) listener();
  }
}
