import { Component, type ErrorInfo, type ReactNode } from 'react';
import {
  activeKey,
  displayKey,
  pinsKey,
  presetsKey,
  recentsKey,
  settingsKey,
  timersKey,
} from '../../storage/keys';
import type { AppStorage } from '../../storage/appStorage';
import styles from './ErrorBoundary.module.css';

interface Props {
  readonly children: ReactNode;
  /** Used only by "Reset saved data". */
  readonly storage: AppStorage;
  /** Reloads the page (`location.reload` in the browser). */
  readonly reload: () => void;
}

interface State {
  readonly failed: boolean;
}

/**
 * Catches render errors and shows a plain message with Reload and "Reset saved data". No error text or stack reaches
 * the screen (ASVS 7.4.1). Reset clears only the app's own seven keys, through `forceRemove` so newer-version data goes
 * too (design 3.11), then reloads.
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(error, info.componentStack); // developer console only (T7 allows console.error here)
  }

  private readonly reset = (): void => {
    const { storage, reload } = this.props;
    storage.forceRemove(settingsKey);
    storage.forceRemove(displayKey);
    storage.forceRemove(recentsKey);
    storage.forceRemove(pinsKey);
    storage.forceRemove(presetsKey);
    storage.forceRemove(timersKey);
    storage.forceRemove(activeKey);
    reload();
  };

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <main className={styles['page']} data-testid="error-fallback">
        <h1 className={styles['title']}>Something went wrong</h1>
        <p className={styles['text']}>
          Reload to try again. If it keeps happening, reset saved data to clear your recent timers
          and settings.
        </p>
        <div className={styles['actions']}>
          <button type="button" className={styles['primary']} onClick={this.props.reload}>
            Reload
          </button>
          <button type="button" className={styles['secondary']} onClick={this.reset}>
            Reset saved data
          </button>
        </div>
      </main>
    );
  }
}
