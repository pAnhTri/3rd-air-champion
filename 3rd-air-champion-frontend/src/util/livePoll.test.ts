import { describe, expect, it } from "vitest";
import { mergeNewById, startLivePoll, type LivePollEnv } from "./livePoll";

// A hand-driven clock and a stand-in for the page, so each case says exactly
// when the host looked away and came back.
const fakeEnv = () => {
  let now = 0;
  let visible = true;
  let nextId = 1;
  const timers = new Map<number, { at: number; cb: () => void }>();
  const wakers = new Set<() => void>();
  const env: LivePollEnv = {
    isVisible: () => visible,
    onWake: (cb) => {
      wakers.add(cb);
      return () => wakers.delete(cb);
    },
    setTimeout: (cb, ms) => {
      const id = nextId++;
      timers.set(id, { at: now + ms, cb });
      return id;
    },
    clearTimeout: (h) => {
      timers.delete(h as number);
    },
    now: () => now,
  };
  const advance = (ms: number) => {
    const end = now + ms;
    for (;;) {
      const due = [...timers.entries()]
        .filter(([, t]) => t.at <= end)
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.delete(due[0]);
      now = due[1].at;
      due[1].cb();
    }
    now = end;
  };
  return {
    env,
    advance,
    hide: () => { visible = false; },
    show: () => { visible = true; wakers.forEach((w) => w()); },
    focus: () => wakers.forEach((w) => w()),
    wakerCount: () => wakers.size,
    timerCount: () => timers.size,
  };
};

const opts = { visibleMs: 10_000, hiddenMs: 30_000, minGapMs: 2_000 };

describe("startLivePoll", () => {
  it("asks once straight away", () => {
    const f = fakeEnv();
    let runs = 0;
    startLivePoll(() => runs++, opts, f.env);
    expect(runs).toBe(1);
  });

  it("asks every 10 seconds while TiMag is on screen", () => {
    const f = fakeEnv();
    let runs = 0;
    startLivePoll(() => runs++, opts, f.env);
    f.advance(30_000);
    expect(runs).toBe(4);
  });

  // The alert sound in a background desk tab depends on this one.
  it("keeps asking at the slower pace while hidden", () => {
    const f = fakeEnv();
    let runs = 0;
    startLivePoll(() => runs++, opts, f.env);
    f.hide();
    f.advance(10_000); // the timer set while visible fires once more
    f.advance(60_000);
    expect(runs).toBe(1 + 1 + 2);
  });

  // The bug the host saw: back on screen, and the count stayed old until the
  // next timer.
  it("asks the moment the app comes back, not on the next timer", () => {
    const f = fakeEnv();
    let runs = 0;
    startLivePoll(() => runs++, opts, f.env);
    f.hide();
    f.advance(15_000);
    const before = runs;
    f.show();
    expect(runs).toBe(before + 1);
  });

  it("goes back to the fast pace after coming back", () => {
    const f = fakeEnv();
    let runs = 0;
    startLivePoll(() => runs++, opts, f.env);
    f.hide();
    f.advance(40_000);
    f.show();
    const after = runs;
    f.advance(10_000);
    expect(runs).toBe(after + 1);
  });

  // focus and visibilitychange land together on one return.
  it("does not ask twice for one return", () => {
    const f = fakeEnv();
    let runs = 0;
    startLivePoll(() => runs++, opts, f.env);
    f.hide();
    f.advance(15_000);
    f.show();
    f.focus();
    expect(runs).toBe(1 + 1 + 1);
  });

  it("stops asking and lets go of the page once stopped", () => {
    const f = fakeEnv();
    let runs = 0;
    const stop = startLivePoll(() => runs++, opts, f.env);
    stop();
    f.advance(60_000);
    f.focus();
    expect(runs).toBe(1);
    expect(f.wakerCount()).toBe(0);
    expect(f.timerCount()).toBe(0);
  });
});

describe("mergeNewById", () => {
  type Row = { id: string; status: string };

  it("adds a request that arrived while the list was open", () => {
    const current: Row[] = [{ id: "a", status: "pending" }];
    const fetched: Row[] = [{ id: "a", status: "pending" }, { id: "b", status: "pending" }];
    expect(mergeNewById(current, fetched).map((r) => r.id)).toEqual(["a", "b"]);
  });

  // The host just declined "a"; the server has not caught up yet.
  it("leaves a row the host already changed on screen as it is", () => {
    const current: Row[] = [{ id: "a", status: "cancelled" }];
    const fetched: Row[] = [{ id: "a", status: "pending" }];
    expect(mergeNewById(current, fetched)).toEqual([{ id: "a", status: "cancelled" }]);
  });

  it("does not bring back a request the host just deleted", () => {
    const current: Row[] = [];
    const fetched: Row[] = [{ id: "gone", status: "pending" }];
    expect(mergeNewById(current, fetched, new Set(["gone"]))).toEqual([]);
  });

  it("hands back the same list when nothing is new, so React skips a render", () => {
    const current: Row[] = [{ id: "a", status: "pending" }];
    expect(mergeNewById(current, [{ id: "a", status: "pending" }])).toBe(current);
  });
});
