import { buildGuestStatement, NightBooking, statementYear } from "../guestStatement";

// A guest's year as one statement (Alaa, 2026-12-16: "Can you send me my bills
// in 2026 — the total"). Each case is a way the total could be wrong while
// still looking right to a guest who adds it up for an employer or the tax man.

const ALAA = "a".repeat(24);
const OTHER = "b".repeat(24);
const KING = "c".repeat(24);
const CHILL = "d".repeat(24);
const roomNames = new Map([
  [KING, "King"],
  [CHILL, "Chill"],
]);

const DAY_MS = 86_400_000;
const key = (start: string, i: number) => new Date(Date.parse(`${start}T00:00:00Z`) + i * DAY_MS).toISOString().slice(0, 10);

// A stay as the calendar stores it: one row per night, each carrying the
// stay's start date and fees.
const stay = (
  start: string,
  prices: number[],
  opts: { guest?: string; room?: string; fees?: { label: string; amount: number }[]; reserved?: boolean; bookedOn?: string } = {},
) =>
  prices.map((price, i) => ({
    date: new Date(`${key(start, i)}T00:00:00Z`),
    booking: {
      guest: opts.guest ?? ALAA,
      room: opts.room ?? KING,
      price,
      fees: opts.fees ?? [],
      startDate: new Date(`${start}T00:00:00Z`),
      reserved: !!opts.reserved,
      bookedOn: opts.bookedOn ?? "",
    } as NightBooking,
  }));

// Nights onto days, several bookings per day where they share one.
const days = (...nights: ReturnType<typeof stay>[]) => {
  const byKey = new Map<string, { date: Date; bookings: NightBooking[] }>();
  for (const n of nights.flat()) {
    const k = n.date.toISOString().slice(0, 10);
    const d = byKey.get(k) ?? { date: n.date, bookings: [] };
    d.bookings.push(n.booking);
    byKey.set(k, d);
  }
  return [...byKey.values()];
};

const build = (year: number, d: ReturnType<typeof days>, extra: Partial<Parameters<typeof buildGuestStatement>[0]> = {}) =>
  buildGuestStatement({ year, guestId: ALAA, guestName: "Alaa", days: d, roomNames, charges: [], credits: [], ...extra });

describe("a guest's yearly statement", () => {
  it("adds every night at its own price, and fees once per stay", () => {
    const s = build(2026, days(stay("2026-03-01", [80, 80, 95], { fees: [{ label: "Cleaning", amount: 25 }] })));
    expect(s.stays).toHaveLength(1);
    expect(s.stays[0]).toMatchObject({ start: "2026-03-01", checkout: "2026-03-04", room: "King", nights: 3, nightsAmount: 255, total: 280 });
    expect(s.totals.total).toBe(280);
    expect(s.nights).toBe(3);
  });

  it("lists each stay on its own, in date order", () => {
    const s = build(2026, days(stay("2026-07-10", [70]), stay("2026-02-01", [80, 80], { room: CHILL })));
    expect(s.stays.map((x) => [x.start, x.room, x.total])).toEqual([
      ["2026-02-01", "Chill", 160],
      ["2026-07-10", "King", 70],
    ]);
    expect(s.totals.total).toBe(230);
  });

  // Back to back in one room is two stays, each with its own fees.
  it("keeps two stays apart when one starts the morning the other ends", () => {
    const s = build(
      2026,
      days(
        stay("2026-05-01", [80, 80], { fees: [{ label: "Parking", amount: 10 }] }),
        stay("2026-05-03", [80], { fees: [{ label: "Parking", amount: 10 }] }),
      ),
    );
    expect(s.stays).toHaveLength(2);
    expect(s.totals.total).toBe(260);
  });

  it("leaves out other years", () => {
    const s = build(2026, days(stay("2025-06-01", [80]), stay("2027-01-05", [80]), stay("2026-06-01", [90])));
    expect(s.stays.map((x) => x.start)).toEqual(["2026-06-01"]);
    expect(s.totals.total).toBe(90);
  });

  // Each night in its own year, as the monthly bill splits a stay across two
  // months. The fees go with the night the stay starts.
  it("splits a stay across New Year by the night", () => {
    const d = days(stay("2025-12-30", [80, 80, 90, 90], { fees: [{ label: "Cleaning", amount: 20 }] }));
    const last = build(2025, d);
    const next = build(2026, d);
    expect(last.stays[0]).toMatchObject({ nights: 2, stayNights: 4, total: 180, checkout: "2026-01-03" });
    expect(next.stays[0]).toMatchObject({ nights: 2, stayNights: 4, total: 180, fees: [], start: "2025-12-30" });
    expect(last.totals.total + next.totals.total).toBe(80 + 80 + 90 + 90 + 20);
  });

  it("takes a discount off", () => {
    const s = build(2026, days(stay("2026-04-01", [80, 80], { fees: [{ label: "Loyalty discount", amount: -10 }] })));
    expect(s.totals.total).toBe(150);
  });

  // Family stays at $0 on purpose (CLAUDE.md). That is a real stay at $0.
  it("lists a family stay at $0 rather than dropping it", () => {
    const s = build(2026, days(stay("2026-08-01", [0, 0])));
    expect(s.stays).toHaveLength(1);
    expect(s.stays[0].total).toBe(0);
    expect(s.nights).toBe(2);
  });

  // A held stay is owed, not paid: in the year's bill, and in what is left.
  it("counts a held stay in the total and in what is still to pay", () => {
    const s = build(2026, days(stay("2026-09-01", [80]), stay("2026-12-20", [85, 85], { reserved: true })));
    expect(s.stays.map((x) => x.status)).toEqual(["confirmed", "reserved"]);
    expect(s.totals.total).toBe(250);
    expect(s.totals.toPay).toBe(170);
  });

  // A cancelled stay can stay in a night's record beside the stay that
  // replaced it. Only the newer one is the house's real booking.
  it("never bills a night whose booking was replaced by another guest's", () => {
    const s = build(
      2026,
      days(
        stay("2026-10-01", [80, 80], { bookedOn: "2026-09-01" }),
        stay("2026-10-01", [95, 95], { guest: OTHER, bookedOn: "2026-09-10" }),
      ),
    );
    expect(s.stays).toHaveLength(0);
    expect(s.totals.total).toBe(0);
  });

  it("never bills a night twice when the guest's own stay was rebooked", () => {
    const s = build(
      2026,
      days(stay("2026-10-01", [80, 80], { bookedOn: "2026-09-01" }), stay("2026-10-01", [75, 75], { bookedOn: "2026-09-10" })),
    );
    expect(s.totals.total).toBe(150);
  });

  it("ignores other guests' stays on the same nights", () => {
    const s = build(2026, days(stay("2026-03-01", [80]), stay("2026-03-01", [99], { guest: OTHER, room: CHILL })));
    expect(s.totals.total).toBe(80);
  });

  it("adds the year's charges, and counts the unpaid ones as still to pay", () => {
    const s = build(2026, days(stay("2026-03-01", [80])), {
      charges: [
        { date: "2026-04-02", label: "Cancellation", note: "2 nights", amount: 40, paid: true },
        { date: "2026-11-02", label: "Damage", note: "", amount: 30, paid: false },
        { date: "2025-11-02", label: "Damage", note: "", amount: 500, paid: false },
      ],
    });
    expect(s.charges.map((c) => c.amount)).toEqual([40, 30]);
    expect(s.totals).toMatchObject({ stays: 80, charges: 70, total: 150, toPay: 30 });
  });

  // Alaa's $25 for being moved from King and Queen to Chill (2026-12-05): once
  // used, it came off what he paid. An unused credit is not money paid.
  it("takes off credits used in the year, and only those", () => {
    const s = build(2026, days(stay("2026-12-01", [80, 80])), {
      credits: [
        { amount: 25, note: "Relocation credit", used: true, usedOn: "2026-12-06" },
        { amount: 10, note: "Not used yet", used: false, usedOn: "" },
        { amount: 15, note: "Last year", used: true, usedOn: "2025-12-01" },
      ],
    });
    expect(s.credits).toEqual([{ usedOn: "2026-12-06", note: "Relocation credit", amount: 25 }]);
    expect(s.totals).toMatchObject({ stays: 160, credits: 25, total: 135 });
  });

  // An unused credit is the guest's, so the bill names it — but beside the
  // total, never in it: nobody has paid with it yet (host, 2026-12-16: Alaa's
  // "$25 credit not on bill").
  it("lists a credit not used yet beside the total, never in it", () => {
    const s = build(2026, days(stay("2026-12-01", [80, 80])), {
      credits: [
        { amount: 25, note: "Moved to Chill", used: false, usedOn: "", givenOn: "2026-12-05" },
        { amount: 10, note: "Given next year", used: false, usedOn: "", givenOn: "2027-01-03" },
        { amount: 15, note: "Already used", used: true, usedOn: "2026-11-01", givenOn: "2026-10-01" },
      ],
    });
    expect(s.unusedCredits).toEqual([{ givenOn: "2026-12-05", note: "Moved to Chill", amount: 25 }]);
    expect(s.totals).toMatchObject({ stays: 160, credits: 15, total: 145 });
  });

  // The night of Dec 31 is the old year's: a night belongs to the date it
  // starts on, whatever morning the guest leaves (host, 2026-12-16).
  it("bills the night of Dec 31 to the year it starts in", () => {
    const d = days(stay("2026-12-31", [70], { fees: [{ label: "Cleaning", amount: 20 }] }));
    const old = build(2026, d);
    expect(old.stays[0]).toMatchObject({ start: "2026-12-31", checkout: "2027-01-01", nights: 1, stayNights: 1, total: 90 });
    expect(old.months).toEqual([expect.objectContaining({ month: "2026-12", nights: 1, total: 90 })]);
    expect(build(2027, d).stays).toEqual([]);
  });

  it("bills Dec 31 to one year and Jan 1 to the next, fees with Dec 31", () => {
    const d = days(stay("2026-12-31", [70, 60], { fees: [{ label: "Cleaning", amount: 20 }] }));
    const old = build(2026, d);
    const next = build(2027, d);
    expect(old.stays[0]).toMatchObject({ nights: 1, stayNights: 2, nightsAmount: 70, total: 90 });
    expect(next.stays[0]).toMatchObject({ nights: 1, stayNights: 2, nightsAmount: 60, fees: [], total: 60, start: "2026-12-31" });
    expect(next.months).toEqual([expect.objectContaining({ month: "2027-01", nights: 1, total: 60 })]);
  });

  it("is empty for a year with nothing in it", () => {
    const s = build(2024, days(stay("2026-03-01", [80])));
    expect(s.stays).toEqual([]);
    expect(s.totals).toEqual({ stays: 0, charges: 0, credits: 0, total: 0, toPay: 0 });
    expect(s.months).toEqual([]);
  });
});

// The bill leads with one line per month — a regular's year stay by stay was
// too long to follow (host, 2026-12-16). The months must add up to the year,
// and split exactly as the monthly bill does.
describe("the statement month by month", () => {
  it("splits a stay across a month end by the night, fees with the start", () => {
    const s = build(2026, days(stay("2026-03-30", [80, 80, 90], { fees: [{ label: "Cleaning", amount: 25 }] })));
    expect(s.months).toEqual([
      { month: "2026-03", nights: 2, stays: 185, charges: 0, credits: 0, total: 185, toPay: 0 },
      { month: "2026-04", nights: 1, stays: 90, charges: 0, credits: 0, total: 90, toPay: 0 },
    ]);
  });

  it("puts charges and credits in their own months, held nights and unpaid charges in what is left", () => {
    const s = build(2026, days(stay("2026-05-01", [80]), stay("2026-12-20", [85, 85], { reserved: true })), {
      charges: [{ date: "2026-05-09", label: "Damage", note: "", amount: 30, paid: false }],
      credits: [{ amount: 25, note: "Relocation", used: true, usedOn: "2026-07-06" }],
    });
    expect(s.months.map((m) => [m.month, m.total, m.toPay])).toEqual([
      ["2026-05", 110, 30],
      ["2026-07", -25, 0],
      ["2026-12", 170, 170],
    ]);
  });

  it("always adds up to the year's total and what is still to pay", () => {
    const s = build(
      2026,
      days(
        stay("2025-12-30", [80, 80, 90], { fees: [{ label: "Cleaning", amount: 20 }] }),
        stay("2026-02-27", [70.5, 70.5, 70.5], { room: CHILL, fees: [{ label: "Discount", amount: -5 }] }),
        stay("2026-11-30", [99, 99], { reserved: true, fees: [{ label: "Cleaning", amount: 20 }] }),
      ),
      { charges: [{ date: "2026-06-01", label: "Late checkout", note: "", amount: 15, paid: false }] },
    );
    const sum = (k: "total" | "toPay" | "nights") => Math.round(s.months.reduce((n, m) => n + m[k], 0) * 100) / 100;
    expect(sum("total")).toBe(s.totals.total);
    expect(sum("toPay")).toBe(s.totals.toPay);
    expect(sum("nights")).toBe(s.nights);
  });
});

describe("the year a statement is asked for", () => {
  const now = new Date("2026-12-16T12:00:00Z");
  it("takes a whole year up to next year", () => {
    expect(statementYear("2026", now)).toBe(2026);
    expect(statementYear(2027, now)).toBe(2027);
  });
  it("refuses anything else", () => {
    expect(statementYear("2028", now)).toBeNull();
    expect(statementYear("20x6", now)).toBeNull();
    expect(statementYear(2026.5, now)).toBeNull();
    expect(statementYear(undefined, now)).toBeNull();
  });
});
