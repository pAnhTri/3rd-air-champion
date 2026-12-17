import { describe, expect, it } from "vitest";
import { statementSheetHtml } from "./statementSheet";
import { composeStatementText } from "./guestStatementText";
import type { GuestStatement } from "./guestStatementOperations";

// The yearly bill a guest gets. It leads with one line per month because a
// regular's year stay by stay was too long — "the guest will get lost" (host,
// 2026-12-16). Every stay is there only when the host ticks it on.

const stay = (start: string, checkout: string, nights: number, amount: number, reserved = false) => ({
  start, checkout, room: "King", stayNights: nights, nights, nightsAmount: amount, fees: [], total: amount,
  status: reserved ? ("reserved" as const) : ("confirmed" as const),
});

const alaa: GuestStatement = {
  year: 2026,
  guestName: "Alaa <Hassan>",
  stays: [stay("2026-01-05", "2026-01-08", 3, 240), stay("2026-01-19", "2026-01-21", 2, 160), stay("2026-12-20", "2026-12-22", 2, 170, true)],
  charges: [{ date: "2026-01-30", label: "Damage", note: "Lamp", amount: 30, paid: true }],
  credits: [{ usedOn: "2026-07-06", note: "Relocation", amount: 25 }],
  months: [
    { month: "2026-01", nights: 5, stays: 400, charges: 30, credits: 0, total: 430, toPay: 0 },
    { month: "2026-07", nights: 0, stays: 0, charges: 0, credits: 25, total: -25, toPay: 0 },
    { month: "2026-12", nights: 2, stays: 170, charges: 0, credits: 0, total: 170, toPay: 170 },
  ],
  nights: 7,
  totals: { stays: 570, charges: 30, credits: 25, total: 575, toPay: 170 },
};

const count = (html: string, needle: string) => html.split(needle).length - 1;

describe("the yearly bill sheet", () => {
  it("leads with one line per month, then the total and what is still to pay", () => {
    const html = statementSheetHtml(alaa, { issued: new Date(2026, 11, 16) });
    expect(html).toContain("By month");
    expect(html).toContain(">January<");
    expect(html).toContain("incl. $30 charges");
    expect(html).toContain("-$25 credit used");
    expect(html).toContain("$170 not paid yet");
    expect(html).toContain("Total for 2026</span><span>$575");
    expect(html).toContain("Still to pay</span><span>$170");
    expect(html).toContain("Issued Dec 16, 2026");
  });

  it("leaves every stay out until asked for", () => {
    const short = statementSheetHtml(alaa);
    expect(short).not.toContain("Every stay");
    expect(short).not.toContain("Jan 5 – Jan 8");
    const full = statementSheetHtml(alaa, { everyStay: true });
    expect(full).toContain("Every stay");
    expect(full).toContain("Jan 5 – Jan 8");
    expect(full).toContain("Held, not paid yet");
    // The total is said once, not again after the detail.
    expect(count(full, "Total for 2026")).toBe(1);
  });

  it("says paid in full when nothing is left", () => {
    const paid = statementSheetHtml({ ...alaa, totals: { ...alaa.totals, toPay: 0 }, months: alaa.months!.map((m) => ({ ...m, toPay: 0 })) });
    expect(paid).toContain("Paid in full");
    expect(paid).not.toContain("Still to pay");
  });

  it("escapes what people typed", () => {
    expect(statementSheetHtml(alaa)).toContain("Alaa &lt;Hassan&gt;");
  });

  it("still lists the stays from a server that sends no months", () => {
    const html = statementSheetHtml({ ...alaa, months: undefined });
    expect(html).toContain("Jan 5 – Jan 8");
    expect(count(html, "Total for 2026")).toBe(1);
  });

  it("says so when the year is empty", () => {
    const html = statementSheetHtml({ ...alaa, stays: [], charges: [], credits: [], months: [], nights: 0, totals: { stays: 0, charges: 0, credits: 0, total: 0, toPay: 0 } });
    expect(html).toContain("No stays or charges in 2026.");
    expect(html).not.toContain("Paid in full");
  });
});

// Year-end (host, 2026-12-16, on Alaa's bill): a credit not used yet was
// missing, and a bill downloaded mid-December said nothing of the stays that
// could still be booked before New Year.
describe("the yearly bill at the end of the year", () => {
  const withCredit = { ...alaa, unusedCredits: [{ givenOn: "2026-12-05", note: "Moved to Chill", amount: 25 }] };

  it("names a credit not used yet under the total, without taking it off", () => {
    const html = statementSheetHtml(withCredit, { issued: new Date(2026, 11, 16) });
    expect(html).toContain("Credit not used yet");
    expect(html).toContain("Moved to Chill");
    expect(html).toContain("$25</span></div></div>");
    expect(html).toContain("$575");
    const text = composeStatementText(withCredit, "Anh-Tuan", false, new Date(2026, 11, 16));
    expect(text).toContain("Total for 2026 = $575");
    expect(text).toContain("Credit not used yet = $25 (Moved to Chill)");
  });

  it("says what day it counts to while the year is still running", () => {
    const html = statementSheetHtml(alaa, { issued: new Date(2026, 11, 16) });
    expect(html).toContain("As of Dec 16, 2026. A stay booked after this date isn&#39;t on this statement.");
    expect(composeStatementText(alaa, "Anh-Tuan", false, new Date(2026, 11, 16))).toContain(
      "As of Dec 16, 2026. A stay booked after today isn't included.",
    );
  });

  it("says nothing of the kind once the year is over", () => {
    const html = statementSheetHtml(alaa, { issued: new Date(2027, 0, 2) });
    expect(html).not.toContain("As of");
    expect(composeStatementText(alaa, "Anh-Tuan", false, new Date(2027, 0, 2))).not.toContain("As of");
  });
});

describe("the yearly bill as a text", () => {
  it("is a line per month, not a line per stay", () => {
    const text = composeStatementText(alaa, "Anh-Tuan");
    expect(text).toContain("* Jan: 5 nights, $430 (incl. $30 charges)");
    expect(text).toContain("* Jul: -$25 (-$25 credit)");
    expect(text).toContain("* Dec: 2 nights, $170 ($170 not paid yet)");
    expect(text).not.toContain("Jan 5 – Jan 8");
    expect(text).toContain("Total for 2026 = $575");
  });

  it("lists every stay when the host ticks it on", () => {
    expect(composeStatementText(alaa, "Anh-Tuan", true)).toContain("* Jan 5 – Jan 8, 3 nights, King: $240");
  });
});

// TiBook shows guests this same sheet in their language. A line the sheet says
// that a dictionary lacks would show a Korean guest an English word mid-bill.
import { DE } from "../i18n/de";
import { ES } from "../i18n/es";
import { KO } from "../i18n/ko";
import { VI } from "../i18n/vi";
import { ZH } from "../i18n/zh";

describe("the yearly bill sheet in a guest's language", () => {
  const said = new Set<string>();
  const record = (en: string, vars?: Record<string, string | number>) => {
    said.add(en);
    return vars ? en.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : en;
  };
  const withFee = { ...alaa, stays: [{ ...alaa.stays[0], nights: 2, fees: [{ label: "", amount: 20 }, { label: "", amount: -5 }] }, ...alaa.stays.slice(1)] };
  statementSheetHtml(withFee, { everyStay: true, t: record });
  statementSheetHtml({ ...alaa, totals: { ...alaa.totals, toPay: 0 } }, { t: record });
  statementSheetHtml({ ...alaa, stays: [], charges: [], credits: [], months: [] }, { t: record });
  statementSheetHtml(
    { ...alaa, unusedCredits: [{ givenOn: "2026-12-05", note: "", amount: 25 }] },
    { t: record, issued: new Date(2026, 11, 16) },
  );

  it.each([["de", DE], ["es", ES], ["ko", KO], ["vi", VI], ["zh", ZH]] as const)("has every line of it in %s", (_, dict) => {
    expect([...said].filter((en) => !(en in dict))).toEqual([]);
  });

  it("is written by the translator it is given", () => {
    const html = statementSheetHtml(alaa, { t: (en, vars) => `«${record(en, vars)}»` });
    expect(html).toContain("«By month»");
    expect(html).toContain("«Total for 2026»");
    expect(html).not.toMatch(/>By month</);
  });
});
