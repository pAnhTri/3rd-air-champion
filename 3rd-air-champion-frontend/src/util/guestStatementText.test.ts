import { describe, expect, it } from "vitest";
import { composeStatementText, dollars, statementLines } from "./guestStatementText";
import type { GuestStatement } from "./guestStatementOperations";

// The statement as the host texts it. A guest reads this to add up a year for
// an employer or a tax return, so each line has to say what the money was for.

const base = (over: Partial<GuestStatement> = {}): GuestStatement => ({
  year: 2026,
  guestName: "Alaa Hassan",
  stays: [],
  charges: [],
  credits: [],
  nights: 0,
  totals: { stays: 0, charges: 0, credits: 0, total: 0, toPay: 0 },
  ...over,
});

describe("the yearly statement text", () => {
  it("writes money the way the confirmation does", () => {
    expect(dollars(80)).toBe("$80");
    expect(dollars(80.5)).toBe("$80.50");
    expect(dollars(-25)).toBe("-$25");
    expect(dollars(7700)).toBe("$7,700");
    expect(dollars(1234.5)).toBe("$1,234.50");
  });

  it("lists each stay with its nights, room and amount, then the total", () => {
    const text = composeStatementText(
      base({
        stays: [
          { start: "2026-03-01", checkout: "2026-03-04", room: "Chill", stayNights: 3, nights: 3, nightsAmount: 240, fees: [{ label: "Cleaning", amount: 20 }], total: 260, status: "confirmed" },
        ],
        credits: [{ usedOn: "2026-12-06", note: "Relocation credit", amount: 25 }],
        nights: 3,
        totals: { stays: 260, charges: 0, credits: 25, total: 235, toPay: 0 },
      }),
      "Anh-Tuan",
    );
    expect(text).toContain("Hi Alaa,");
    expect(text).toContain("* Mar 1 – Mar 4, 3 nights, Chill: $240");
    expect(text).toContain("Cleaning: $20");
    expect(text).toContain("credit used (Relocation credit): -$25");
    expect(text).toContain("Total for 2026 = $235");
    expect(text).not.toContain("Still to pay");
    expect(text).toContain("our promise to you");
  });

  // A stay across New Year is billed night by night in each year.
  it("says how much of a stay across New Year this year covers", () => {
    const [line] = statementLines(
      base({
        stays: [
          { start: "2025-12-30", checkout: "2026-01-03", room: "King", stayNights: 4, nights: 2, nightsAmount: 180, fees: [], total: 180, status: "confirmed" },
        ],
      }),
    );
    expect(line).toBe("* Dec 30, 2025 – Jan 3, 2 of 4 nights in 2026, King: $180");
  });

  it("names what is still to pay, held stays and unpaid charges", () => {
    const text = composeStatementText(
      base({
        stays: [
          { start: "2026-12-20", checkout: "2026-12-22", room: "King", stayNights: 2, nights: 2, nightsAmount: 170, fees: [], total: 170, status: "reserved" },
        ],
        charges: [{ date: "2026-11-02", label: "Damage", note: "", amount: 30, paid: false }],
        totals: { stays: 170, charges: 30, credits: 0, total: 200, toPay: 200 },
      }),
    );
    expect(text).toContain("King: $170 (held, not paid yet)");
    expect(text).toContain("Damage: $30 (not paid yet)");
    expect(text).toContain("Still to pay = $200");
  });

  it("says so when the year had nothing in it", () => {
    expect(composeStatementText(base())).toContain("You had no stays with us in 2026.");
  });
});
