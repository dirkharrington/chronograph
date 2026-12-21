/**
 * Moves focus to the section of the timer with this id (design 3.17.6). Without an id, or when it isn't on the page:
 * the one timer's section, or the idle section, or with several timers `#timers-heading` (the first section until the
 * heading exists). Call it after the DOM has the change (flushSync).
 * Finds the section by walking `[data-timer-id]` elements and comparing `dataset.timerId`; it never builds a selector
 * from an id, so an id with quotes or brackets can't break out of one.
 */
export function focusTimer(id?: string): void {
  const sections = [...document.querySelectorAll<HTMLElement>('[data-timer-id]')];
  const byId =
    id === undefined ? undefined : sections.find((section) => section.dataset['timerId'] === id);
  const target =
    byId ??
    (sections.length === 0
      ? document.querySelector<HTMLElement>('section[aria-labelledby="timer-label"]')
      : sections.length === 1
        ? sections[0]
        : (document.getElementById('timers-heading') ?? sections[0]));
  target?.focus();
}
