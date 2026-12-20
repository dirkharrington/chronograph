import { toDisplayLabel } from '../domain/duration';

export type NotifyPermission = 'default' | 'granted' | 'denied' | 'unsupported';

export interface Notifier {
  permission(): NotifyPermission;
  /** Must be called from a user gesture (settings toggle). */
  request(): Promise<NotifyPermission>;
  /**
   * No-op unless permission is 'granted'. Uses new Notification(); falls back to registration.showNotification().
   * title and body each pass through toDisplayLabel first (stripped, at most 40 code points); null becomes ''.
   */
  show(title: string, body: string): void;
  close(): void;
}

// One fixed tag, so a new notification replaces the old one and close() can find service worker ones by tag.
const TAG = 'chronograph';

export function createNotifier(deps: {
  NotificationCtor: typeof Notification | undefined;
  getRegistration: () => Promise<ServiceWorkerRegistration | undefined>;
  focusWindow: () => void;
}): Notifier {
  const { NotificationCtor, getRegistration, focusWindow } = deps;
  let current: Notification | null = null;
  let viaServiceWorker = false;

  const permission = (): NotifyPermission =>
    NotificationCtor === undefined ? 'unsupported' : NotificationCtor.permission;

  /** Android Chrome throws from the constructor; the service worker route works there (ADR 0004). */
  const showViaRegistration = (title: string, body: string): void => {
    viaServiceWorker = true;
    getRegistration()
      .then((reg) => reg?.showNotification(title, { body, tag: TAG, requireInteraction: true }))
      .catch(() => undefined);
  };

  return {
    permission,
    async request() {
      if (NotificationCtor === undefined) return 'unsupported';
      try {
        return await NotificationCtor.requestPermission();
      } catch {
        return permission();
      }
    },
    show(rawTitle, rawBody) {
      if (NotificationCtor === undefined || permission() !== 'granted') return;
      // Labels are user text; sanitise them before they reach the operating system's notification UI.
      const title = toDisplayLabel(rawTitle) ?? '';
      const body = toDisplayLabel(rawBody) ?? '';
      try {
        const n = new NotificationCtor(title, { body, tag: TAG, requireInteraction: true });
        n.onclick = () => {
          focusWindow();
          n.close();
        };
        current = n;
        viaServiceWorker = false;
      } catch {
        showViaRegistration(title, body);
      }
    },
    close() {
      current?.close();
      current = null;
      // A notification shown through the registration has no object to close, so look it up by tag.
      if (!viaServiceWorker) return;
      viaServiceWorker = false;
      getRegistration()
        .then((reg) => reg?.getNotifications({ tag: TAG }))
        .then((list) => list?.forEach((n) => n.close()))
        .catch(() => undefined);
    },
  };
}
