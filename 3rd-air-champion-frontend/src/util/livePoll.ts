// Keeps a count fresh without a socket, by asking the server again.
//
// Why this exists: TiMag found out about a guest's booking request only on a
// fixed 30-second timer. That was not the worst of it. A phone freezes a PWA's
// timers the moment it leaves the screen, and nothing asked again when TiMag
// came back — so the host would unlock the phone, open TiMag and stare at the
// old count for up to another 30 seconds while the request sat on the server
// (host, 2026-12-13: "can it detect faster?").
//
// So, three things, in order of how much they matter:
//   1. Ask straight away when the app comes back to the front (visibilitychange,
//      focus, and back online after a dropped connection).
//   2. Ask often while the host is actually looking at it.
//   3. Keep asking, at the old slower pace, while it is in a background tab —
//      the alert sound is how a host at a desk hears about a request while
//      working in another tab, so the hidden-tab poll must not stop.
//
// The environment is passed in so the timing can be tested without a browser.

export interface LivePollEnv {
  isVisible: () => boolean;
  /** Subscribe to "the app may have come back"; returns an unsubscribe. */
  onWake: (cb: () => void) => () => void;
  setTimeout: (cb: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
  now: () => number;
}

export interface LivePollOptions {
  /** Cadence while TiMag is on screen. */
  visibleMs: number;
  /** Cadence while hidden (browsers may stretch this further; that is fine). */
  hiddenMs: number;
  /**
   * focus and visibilitychange usually fire together on the same return. Two
   * requests a few ms apart would tell the host nothing new, so a wake inside
   * this gap of the last run is skipped.
   */
  minGapMs?: number;
}

export const browserLivePollEnv = (): LivePollEnv => ({
  isVisible: () => document.visibilityState === "visible",
  onWake: (cb) => {
    const onVisible = () => {
      if (document.visibilityState === "visible") cb();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", cb);
    window.addEventListener("online", cb);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", cb);
      window.removeEventListener("online", cb);
    };
  },
  setTimeout: (cb, ms) => window.setTimeout(cb, ms),
  clearTimeout: (h) => window.clearTimeout(h as number),
  now: () => Date.now(),
});

/**
 * Runs `run` now, then again on the visible/hidden cadence, and at once
 * whenever the app wakes. Returns a stop function for an effect's cleanup.
 */
export const startLivePoll = (
  run: () => void,
  { visibleMs, hiddenMs, minGapMs = 2_000 }: LivePollOptions,
  env: LivePollEnv = browserLivePollEnv(),
): (() => void) => {
  let stopped = false;
  let timer: unknown = null;
  let lastRun = -Infinity;

  const schedule = () => {
    if (stopped) return;
    if (timer !== null) env.clearTimeout(timer);
    // Re-read visibility every time: a timer set while hidden must not keep
    // the slow pace once the host is back looking at the screen.
    timer = env.setTimeout(tick, env.isVisible() ? visibleMs : hiddenMs);
  };

  const tick = () => {
    if (stopped) return;
    lastRun = env.now();
    run();
    schedule();
  };

  const onWake = () => {
    if (stopped) return;
    if (env.now() - lastRun < minGapMs) {
      // Just asked. Still move the next timer onto the visible pace.
      schedule();
      return;
    }
    tick();
  };

  const unsubscribe = env.onWake(onWake);
  tick();

  return () => {
    stopped = true;
    if (timer !== null) env.clearTimeout(timer);
    unsubscribe();
  };
};

/**
 * Adds rows the server has that this list does not, leaving every row already
 * here exactly as it is.
 *
 * For a list the host is working in: the booking-request list changes a row's
 * status on screen before the server has confirmed it (accept, decline, put
 * back to pending), so replacing the list wholesale on a poll could flash a
 * row back to its old state mid-action. Only what is new is taken. `skipIds`
 * holds rows the host has deleted here, so one whose delete is still on its
 * way to the server does not reappear.
 */
export const mergeNewById = <T extends { id: string }>(
  current: T[],
  fetched: T[],
  skipIds: ReadonlySet<string> = new Set(),
): T[] => {
  const have = new Set(current.map((r) => r.id));
  const added = fetched.filter((r) => !have.has(r.id) && !skipIds.has(r.id));
  return added.length === 0 ? current : [...current, ...added];
};
