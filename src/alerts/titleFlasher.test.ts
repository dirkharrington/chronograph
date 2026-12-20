import { createTitleFlasher } from './titleFlasher';

function setup() {
  const doc = { title: 'Chronograph' };
  let next = 1;
  const pending = new Map<number, () => void>();
  const scheduler = {
    setTimeout: vi.fn((cb: () => void) => {
      const id = next++;
      pending.set(id, cb);
      return id;
    }),
    clearTimeout: vi.fn((id: number) => {
      pending.delete(id);
    }),
  };
  /** Fires the single pending timer, as the browser would after 1000 ms. */
  const fire = () => {
    const [id, cb] = [...pending.entries()][0] as [number, () => void];
    pending.delete(id);
    cb();
  };
  return { doc, scheduler, pending, fire, flasher: createTitleFlasher({ doc, scheduler }) };
}

describe('createTitleFlasher', () => {
  it('shows the alert title immediately, then alternates every 1000 ms', () => {
    const { doc, scheduler, fire, flasher } = setup();
    flasher.start('Tea');
    expect(doc.title).toBe("Time's up: Tea");
    expect(scheduler.setTimeout).toHaveBeenLastCalledWith(expect.any(Function), 1000);
    fire();
    expect(doc.title).toBe('Chronograph');
    fire();
    expect(doc.title).toBe("Time's up: Tea");
    expect(scheduler.setTimeout).toHaveBeenCalledTimes(3);
  });

  it('strips format characters and caps a long label in the title', () => {
    const { doc, flasher } = setup();
    flasher.start(`te\u202Ea${'x'.repeat(200)}`);
    expect(doc.title).toBe(`Time's up: tea${'x'.repeat(36)}\u2026`);
  });

  it('uses the plain alert title when the label strips to nothing', () => {
    const { doc, flasher } = setup();
    // A right-to-left override and a zero-width space: both are stripped, so no label is left.
    flasher.start('\u202E\u200B');
    expect(doc.title).toBe("Time's up");
  });

  it('uses a plain alert title when there is no label', () => {
    const { doc, flasher } = setup();
    flasher.start(null);
    expect(doc.title).toBe("Time's up");
  });

  it('stop cancels the timer and restores the base title', () => {
    const { doc, pending, flasher } = setup();
    flasher.start('Tea');
    flasher.stop();
    expect(doc.title).toBe('Chronograph');
    expect(pending.size).toBe(0);
  });

  it('stop restores the title set through setBase', () => {
    const { doc, fire, flasher } = setup();
    flasher.setBase('04:30 Chronograph');
    flasher.start('Tea');
    fire();
    expect(doc.title).toBe('04:30 Chronograph');
    flasher.stop();
    expect(doc.title).toBe('04:30 Chronograph');
  });

  it('setBase while idle updates the title', () => {
    const { doc, flasher } = setup();
    flasher.setBase('Ready');
    expect(doc.title).toBe('Ready');
  });

  it('setBase during the alert phase waits for the next off phase', () => {
    const { doc, fire, flasher } = setup();
    flasher.start('Tea');
    flasher.setBase('New base');
    expect(doc.title).toBe("Time's up: Tea");
    fire();
    expect(doc.title).toBe('New base');
  });

  it('setBase during the base phase updates immediately', () => {
    const { doc, fire, flasher } = setup();
    flasher.start('Tea');
    fire();
    flasher.setBase('New base');
    expect(doc.title).toBe('New base');
  });

  it('start twice keeps a single timer', () => {
    const { pending, scheduler, flasher } = setup();
    flasher.start('One');
    flasher.start('Two');
    expect(pending.size).toBe(1);
    expect(scheduler.clearTimeout).toHaveBeenCalledTimes(1);
  });

  it('stop when idle is harmless', () => {
    const { doc, scheduler, flasher } = setup();
    flasher.stop();
    expect(doc.title).toBe('Chronograph');
    expect(scheduler.clearTimeout).not.toHaveBeenCalled();
  });
});
