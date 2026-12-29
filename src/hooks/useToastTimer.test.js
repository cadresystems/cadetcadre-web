import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createToastTimer, MIN_AFTER_HOVER } from './useToastTimer';

describe('toast timer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('closes after its time', () => {
    const close = vi.fn();
    createToastTimer().start(close, 3000);
    vi.advanceTimersByTime(2999);
    expect(close).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(close).toHaveBeenCalledOnce();
  });

  it('waits while the mouse is over it, then uses the time that was left', () => {
    const close = vi.fn();
    const t = createToastTimer();
    t.start(close, 3000);
    vi.advanceTimersByTime(1000);
    t.hold.onMouseEnter();
    vi.advanceTimersByTime(60000);
    expect(close).not.toHaveBeenCalled();
    t.hold.onMouseLeave();
    vi.advanceTimersByTime(1999);
    expect(close).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(close).toHaveBeenCalledOnce();
  });

  it('gives a moment to look away when almost no time was left', () => {
    const close = vi.fn();
    const t = createToastTimer();
    t.start(close, 3000);
    vi.advanceTimersByTime(2990);
    t.hold.onMouseEnter();
    t.hold.onMouseLeave();
    vi.advanceTimersByTime(MIN_AFTER_HOVER - 1);
    expect(close).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(close).toHaveBeenCalledOnce();
  });

  it('a second toast is not closed by the first one\'s timer', () => {
    const first = vi.fn();
    const second = vi.fn();
    const t = createToastTimer();
    t.start(first, 3000);
    vi.advanceTimersByTime(2000);
    t.start(second, 3000);
    vi.advanceTimersByTime(2000);
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(second).toHaveBeenCalledOnce();
  });
});
