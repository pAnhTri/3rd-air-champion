import { format, parseISO } from "date-fns";
import { guestSignoff } from "./cleanerMessage";
import type { GuestStatement, StatementMonth } from "./guestStatementOperations";

// The yearly statement as a text the host sends a guest (Alaa, 2026-12-16:
// "Can you send me my bills in 2026 — the total"). English, like every other
// text TiMag writes to a guest, and laid out like the booking confirmation —
// one line per stay, the arithmetic a guest can follow down to the total.

// Whole dollars stay whole ("$80"), cents show when there are any ("$80.50"),
// as the confirmation writes them. A year runs into thousands, so those get
// their comma ("$7,700") — a bare "$7700" read as unfinished on the bill.
export const dollars = (n: number) => {
  const abs = Math.abs(n);
  const body = Number.isInteger(abs)
    ? abs.toLocaleString("en-US")
    : abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? "-" : ""}$${body}`;
};

// Dates are yyyy-MM-dd strings; parseISO reads them as that calendar day, so no
// timezone moves a night across midnight (CLAUDE.md).
const day = (key: string, year: number) => {
  const d = parseISO(key);
  return format(d, d.getFullYear() === year ? "MMM d" : "MMM d, yyyy");
};

const nightsWord = (n: number) => `${n} night${n === 1 ? "" : "s"}`;

export const statementLines = (s: GuestStatement): string[] => {
  const lines: string[] = [];
  for (const stay of s.stays) {
    const when = `${day(stay.start, s.year)} – ${day(stay.checkout, s.year)}`;
    // A stay across New Year is billed by the night, each in its own year, so
    // say how much of it this statement covers rather than leave the guest to
    // wonder why the nights do not add up.
    const nights =
      stay.nights === stay.stayNights
        ? nightsWord(stay.nights)
        : `${stay.nights} of ${stay.stayNights} nights in ${s.year}`;
    const held = stay.status === "reserved" ? " (held, not paid yet)" : "";
    lines.push(`* ${when}, ${nights}, ${stay.room}: ${dollars(stay.nightsAmount)}${held}`);
    for (const f of stay.fees) lines.push(`   ${f.label || (f.amount < 0 ? "Discount" : "Fee")}: ${dollars(f.amount)}`);
  }
  for (const c of s.charges) {
    const note = c.note ? ` (${c.note})` : "";
    lines.push(`* ${day(c.date, s.year)}, ${c.label}${note}: ${dollars(c.amount)}${c.paid ? "" : " (not paid yet)"}`);
  }
  for (const c of s.credits) {
    const note = c.note ? ` (${c.note})` : "";
    lines.push(`* ${day(c.usedOn, s.year)}, credit used${note}: ${dollars(-c.amount)}`);
  }
  return lines;
};

// One line per month. A regular's year stay by stay is dozens of lines, and
// "the guest will get lost" before the total (host, 2026-12-16) — so the bill
// leads with at most twelve, and every stay is there only when asked for.
export const monthLine = (m: StatementMonth): string => {
  const name = format(parseISO(`${m.month}-01`), "MMM");
  const what = m.nights > 0 ? `${nightsWord(m.nights)}, ` : "";
  const extras = [
    m.charges ? `incl. ${dollars(m.charges)} charges` : "",
    m.credits ? `${dollars(-m.credits)} credit` : "",
    m.toPay > 0 ? `${dollars(m.toPay)} not paid yet` : "",
  ].filter(Boolean);
  return `* ${name}: ${what}${dollars(m.total)}${extras.length ? ` (${extras.join("; ")})` : ""}`;
};

/** Month lines, or every stay when asked — or when the server sent no months. */
export const billLines = (s: GuestStatement, everyStay = false): string[] =>
  everyStay || !s.months ? statementLines(s) : s.months.map(monthLine);

// Credit the guest has not used yet: named under the total, not taken off it
// (see statementSheet).
const openCreditLines = (s: GuestStatement): string[] =>
  (s.unusedCredits ?? [])
    .filter((c) => c.amount > 0)
    .map((c) => `Credit not used yet = ${dollars(c.amount)}${c.note ? ` (${c.note})` : ""}`);

// Sent before the year is out, the total is what was booked that day; a stay
// booked later would make it out of date (host, 2026-12-16).
const asOfLines = (s: GuestStatement, issued: Date): string[] =>
  format(issued, "yyyy-MM-dd") <= `${s.year}-12-31`
    ? ["", `As of ${format(issued, "MMM d, yyyy")}. A stay booked after today isn't included.`]
    : [];

export const composeStatementText = (
  s: GuestStatement,
  senderName?: string,
  everyStay = false,
  issued: Date = new Date(),
): string => {
  const first = s.guestName.trim().split(/\s+/)[0] ?? "";
  const lines = billLines(s, everyStay);
  const body =
    lines.length === 0
      ? `You had no stays with us in ${s.year}.`
      : [
          `Here is your statement for ${s.year}:`,
          "",
          ...lines,
          "",
          `Total for ${s.year} = ${dollars(s.totals.total)}`,
          ...(s.totals.toPay > 0 ? [`Still to pay = ${dollars(s.totals.toPay)}`] : []),
          ...openCreditLines(s),
          ...asOfLines(s, issued),
        ].join("\n");
  return `${first ? `Hi ${first},\n` : ""}${body}\n\n${guestSignoff(senderName)}`;
};
