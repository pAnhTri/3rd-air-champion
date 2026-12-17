import { format, parseISO } from "date-fns";
import { dollars } from "./guestStatementText";
import type { GuestStatement } from "./guestStatementOperations";

// A guest's yearly bill laid out as a document — the page a guest hands an
// employer or keeps for taxes. The first version printed the text message's
// bullet lines on a blank page, and the host called it "very trivial"
// (2026-12-16). TiMag shows THIS sheet on screen and prints the same HTML, so
// what the host reads is exactly what the guest gets.
//
// It leads with ONE LINE PER MONTH. Listing a regular's every stay was dozens
// of rows — "the list is too long and the guest will get lost" (host, same
// day). Every stay, charge and credit is still there for a guest who needs the
// detail, as a second part the host ticks on.
//
// Plain HTML + CSS scoped under `.${SHEET_CLASS}`: it is printed from inside
// the app's own page (util/printInPlace), where unscoped rules would restyle
// TiMag, and Tailwind classes do not survive into a print-only copy reliably.

export const SHEET_CLASS = "tt-sheet";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// The sheet speaks the reader's language. TiMag passes nothing and gets
// English; TiBook passes its `t` and `fmtDate`, so a guest reading in Korean
// gets their bill in Korean — the same sheet, not a plainer one ("the bill of
// the guest in TiBook needs to match the same rendering as TiMag", host,
// 2026-12-16). Every English string below is a TiBook dictionary key.
export type Translate = (en: string, vars?: Record<string, string | number>) => string;
export type FormatDate = (date: Date, pattern: string) => string;
const fillEnglish: Translate = (en, vars) =>
  vars ? en.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : en;

const S = `.${SHEET_CLASS}`;
export const SHEET_CSS = `
${S}{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1f2937;background:#fff;max-width:680px;margin:0 auto;padding:28px 28px 24px;font-size:13px;line-height:1.45;-webkit-print-color-adjust:exact;print-color-adjust:exact}
${S} *{box-sizing:border-box}
${S} .hd{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding-bottom:16px;border-bottom:3px solid #047857}
${S} .brand{font-size:22px;font-weight:800;letter-spacing:-.01em;color:#064e3b}
${S} .brand small{display:block;font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:#6b7280;margin-top:2px}
${S} .doc{text-align:right}
${S} .doc b{display:block;font-size:18px;color:#111827}
${S} .doc span{font-size:11px;color:#6b7280}
${S} .meta{display:flex;justify-content:space-between;gap:16px;margin:18px 0 14px}
${S} .meta .k{font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#6b7280}
${S} .meta .v{font-size:15px;font-weight:700;color:#111827}
${S} .meta .r{text-align:right}
${S} .tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:18px}
${S} .tile{border:1px solid #e5e7eb;border-radius:10px;padding:8px 10px}
${S} .tile .k{font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#6b7280}
${S} .tile .v{font-size:17px;font-weight:800;color:#111827}
${S} .tile.total{background:#ecfdf5;border-color:#a7f3d0}
${S} .tile.total .v{color:#047857}
${S} h3{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#047857;margin:16px 0 6px}
${S} table{width:100%;border-collapse:collapse}
${S} th{font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#6b7280;text-align:left;padding:6px 8px;background:#f9fafb;border-bottom:1px solid #e5e7eb}
${S} td{padding:8px;border-bottom:1px solid #f3f4f6;vertical-align:top}
${S} th.n,${S} td.n{text-align:right;white-space:nowrap}
${S} td.amt{font-weight:700;color:#111827}
${S} tr.sub td{padding-top:2px;padding-bottom:6px;color:#4b5563;font-size:12px;border-bottom:1px solid #f3f4f6}
${S} tr.has-sub td{border-bottom:none}
${S} .room{display:inline-block;font-weight:600;color:#111827}
${S} .dim{color:#6b7280;font-size:12px}
${S} .tag{display:inline-block;margin-top:3px;padding:1px 8px;border-radius:999px;font-size:10px;font-weight:700}
${S} .tag.held{background:#fef3c7;color:#92400e}
${S} .tag.unpaid{background:#fee2e2;color:#991b1b}
${S} .credit{color:#047857}
${S} .sums{margin:18px 0 0 auto;width:280px;max-width:100%}
${S} .sums div{display:flex;justify-content:space-between;padding:4px 0}
${S} .sums .grand{margin-top:6px;padding:10px 12px;border-radius:10px;background:#047857;color:#fff;font-size:16px;font-weight:800}
${S} .sums .due{margin-top:6px;padding:6px 12px;border-radius:10px;background:#fef3c7;color:#92400e;font-weight:700}
${S} .sums .open{margin-top:6px;padding:6px 12px;border-radius:10px;border:1px dashed #a7f3d0;color:#047857;font-weight:600}
${S} .sums .open .dim{display:block;font-weight:400}
${S} .asof{margin:-6px 0 14px;font-size:11px;color:#6b7280}
${S} .sums .paid{margin-top:6px;padding:6px 12px;border-radius:10px;background:#ecfdf5;color:#047857;font-weight:700}
${S} td.mo{font-weight:700;color:#111827}
${S} .detail{margin-top:26px;padding-top:4px;border-top:1px dashed #d1d5db}
${S} .detail h2{font-size:13px;font-weight:800;color:#111827;margin:10px 0 0}
@media print{${S} .detail{break-before:page;border-top:none}}
${S} .empty{padding:18px;text-align:center;color:#6b7280;border:1px dashed #e5e7eb;border-radius:10px}
${S} .ft{margin-top:24px;padding-top:12px;border-top:1px solid #e5e7eb;text-align:center;color:#6b7280;font-size:12px}
${S} .ft q{display:block;margin-top:4px;font-style:italic;color:#064e3b;quotes:none}
@media screen and (max-width:520px){${S}{padding:18px 14px}${S} .brand{font-size:19px}${S} .tile .v{font-size:15px}${S} .meta .v{font-size:14px}}
@media print{${S}{padding:0;max-width:none}}`;

/**
 * The bill as HTML, wrapped in `.tt-sheet`. `issued` is the day it was
 * printed, written on the sheet the way any statement carries its date.
 * `everyStay` adds the stay-by-stay detail after the months.
 */
export const statementSheetHtml = (
  s: GuestStatement,
  opts: { issued?: Date; everyStay?: boolean; t?: Translate; fmt?: FormatDate } = {},
): string => {
  const y = s.year;
  const issued = opts.issued ?? new Date();
  const t = opts.t ?? fillEnglish;
  const fmt = opts.fmt ?? format;
  const tx = (en: string, vars?: Record<string, string | number>) => esc(t(en, vars));
  // yyyy-MM-dd read as that calendar day (parseISO), never through a timezone.
  const md = (key: string) => {
    const d = parseISO(key);
    return fmt(d, d.getFullYear() === y ? "MMM d" : "MMM d, yyyy");
  };
  const nightsWord = (n: number) => t(n === 1 ? "{n} night" : "{n} nights", { n });
  // A server older than the monthly bill sends no months: the stays are then
  // the only breakdown there is, so they show.
  const months = s.months;
  const showDetail = !!opts.everyStay || !months;
  const stays = s.stays
    .map((st) => {
      const nights =
        st.nights === st.stayNights ? nightsWord(st.nights) : t("{n} of {m} nights in {year}", { n: st.nights, m: st.stayNights, year: y });
      const held = st.status === "reserved" ? `<br><span class="tag held">${tx("Held, not paid yet")}</span>` : "";
      const fees = st.fees
        .map(
          (f) =>
            `<tr class="sub"><td></td><td colspan="2">${f.label ? esc(f.label) : tx(f.amount < 0 ? "Discount" : "Fee")}</td><td class="n">${esc(dollars(f.amount))}</td></tr>`,
        )
        .join("");
      return (
        `<tr${fees ? ` class="has-sub"` : ""}><td>${esc(md(st.start))} – ${esc(md(st.checkout))}${held}</td>` +
        `<td><span class="room">${esc(st.room)}</span></td><td class="n">${esc(nights)}</td>` +
        `<td class="n amt">${esc(dollars(st.nightsAmount))}</td></tr>${fees}`
      );
    })
    .join("");

  const charges = s.charges
    .map(
      (c) =>
        `<tr><td>${esc(md(c.date))}</td><td>${esc(c.label)}${c.note ? `<div class="dim">${esc(c.note)}</div>` : ""}` +
        `${c.paid ? "" : `<br><span class="tag unpaid">${tx("Not paid yet")}</span>`}</td><td class="n amt">${esc(dollars(c.amount))}</td></tr>`,
    )
    .join("");

  const credits = s.credits
    .map(
      (c) =>
        `<tr><td>${esc(md(c.usedOn))}</td><td>${tx("Credit used")}${c.note ? `<div class="dim">${esc(c.note)}</div>` : ""}</td>` +
        `<td class="n amt credit">${esc(dollars(-c.amount))}</td></tr>`,
    )
    .join("");

  const monthRows = (months ?? [])
    .map((m) => {
      const extras = [
        m.charges ? tx("incl. {amount} charges", { amount: dollars(m.charges) }) : "",
        m.credits ? tx("{amount} credit used", { amount: dollars(-m.credits) }) : "",
      ].filter(Boolean);
      return (
        `<tr><td class="mo">${esc(fmt(parseISO(`${m.month}-01`), "MMMM"))}` +
        `${extras.length ? `<div class="dim">${extras.join(" · ")}</div>` : ""}` +
        `${m.toPay > 0 ? `<br><span class="tag held">${tx("{amount} not paid yet", { amount: dollars(m.toPay) })}</span>` : ""}</td>` +
        `<td class="n">${m.nights || "–"}</td><td class="n amt">${esc(dollars(m.total))}</td></tr>`
      );
    })
    .join("");

  const nothing = !stays && !charges && !credits;
  const tot = s.totals;
  // Sub-lines only when there is more than stays to add up; a bill that is
  // stays alone goes straight to its total.
  const subLines =
    charges || credits
      ? `<div><span>${tx("Stays")}</span><span>${esc(dollars(tot.stays))}</span></div>` +
        (charges ? `<div><span>${tx("Charges")}</span><span>${esc(dollars(tot.charges))}</span></div>` : "") +
        (credits ? `<div class="credit"><span>${tx("Credits used")}</span><span>${esc(dollars(-tot.credits))}</span></div>` : "")
      : "";
  const status =
    tot.toPay > 0
      ? `<div class="due"><span>${tx("Still to pay")}</span><span>${esc(dollars(tot.toPay))}</span></div>`
      : nothing
        ? ""
        : `<div class="paid"><span>${tx("Paid in full")}</span><span>✓</span></div>`;

  // A credit not used yet is the guest's, so the bill names it — beside the
  // total, not in it, since nobody has paid with it (host, 2026-12-16: Alaa's
  // "$25 credit not on bill").
  const open = (s.unusedCredits ?? []).filter((c) => c.amount > 0);
  const openSum = open.reduce((sum, c) => sum + c.amount, 0);
  const openLine = open.length
    ? `<div class="open"><span>${tx("Credit not used yet")}${open.some((c) => c.note) ? `<span class="dim">${esc(open.map((c) => c.note).filter(Boolean).join(" · "))}</span>` : ""}</span><span>${esc(dollars(Math.round(openSum * 100) / 100))}</span></div>`
    : "";
  const grand = `<div class="sums">${subLines}<div class="grand"><span>${tx("Total for {year}", { year: y })}</span><span>${esc(dollars(tot.total))}</span></div>${status}${openLine}</div>`;
  // A bill issued before the year is out counts what was booked that day,
  // nights still to come included. A stay booked after it is not on it, so the
  // sheet says when it was true (host, 2026-12-16: "Dec 17–31 stay makes
  // downloaded total stale").
  const asOf =
    format(issued, "yyyy-MM-dd") <= `${y}-12-31`
      ? `<div class="asof">${tx("As of {date}. A stay booked after this date isn't on this statement.", { date: fmt(issued, "MMM d, yyyy") })}</div>`
      : "";
  const period = `${fmt(new Date(y, 0, 1), "MMM d")} – ${fmt(new Date(y, 11, 31), "MMM d, yyyy")}`;
  const th = (en: string, right = false) => `<th${right ? ` class="n"` : ""}>${tx(en)}</th>`;

  return `<div class="${SHEET_CLASS}">
<div class="hd"><div class="brand">TT House<small>${tx("Short stays · Silicon Valley")}</small></div>
<div class="doc"><b>${tx("Statement {year}", { year: y })}</b><span>${tx("Issued {date}", { date: fmt(issued, "MMM d, yyyy") })}</span></div></div>
<div class="meta"><div><div class="k">${tx("Billed to")}</div><div class="v">${esc(s.guestName)}</div></div>
<div class="r"><div class="k">${tx("Period")}</div><div class="v">${esc(period)}</div></div></div>
${asOf}
<div class="tiles"><div class="tile"><div class="k">${tx("Stays")}</div><div class="v">${s.stays.length}</div></div>
<div class="tile"><div class="k">${tx("Nights")}</div><div class="v">${s.nights}</div></div>
<div class="tile total"><div class="k">${tx("Total")}</div><div class="v">${esc(dollars(tot.total))}</div></div></div>
${nothing ? `<div class="empty">${tx("No stays or charges in {year}.", { year: y })}</div>` : ""}
${monthRows ? `<h3>${tx("By month")}</h3><table><thead><tr>${th("Month")}${th("Nights", true)}${th("Amount", true)}</tr></thead><tbody>${monthRows}</tbody></table>` : ""}
${nothing || !months ? "" : grand}
${showDetail && !nothing ? `<div class="${months ? "detail" : ""}">${months ? `<h2>${tx("Every stay")}</h2>` : ""}` : ""}
${stays && showDetail ? `<h3>${tx("Stays")}</h3><table><thead><tr>${th("Dates")}${th("Room")}${th("Nights", true)}${th("Amount", true)}</tr></thead><tbody>${stays}</tbody></table>` : ""}
${charges && showDetail ? `<h3>${tx("Charges")}</h3><table><thead><tr>${th("Date")}${th("Charge")}${th("Amount", true)}</tr></thead><tbody>${charges}</tbody></table>` : ""}
${credits && showDetail ? `<h3>${tx("Credits")}</h3><table><thead><tr>${th("Date")}${th("Credit")}${th("Amount", true)}</tr></thead><tbody>${credits}</tbody></table>` : ""}
${nothing || months ? "" : grand}
${showDetail && !nothing ? "</div>" : ""}
<div class="ft">${tx("Thank you for staying with us.")}<q>${tx("“Your comfort. Our mission.” — TT House's promise to you")}</q></div>
</div>`;
};
