import { useEffect, useMemo, useState } from "react";
import { parseISO } from "date-fns";
import { useTiBookTheme } from "../../contexts/TiBookThemeContext";
import { useTiBookLang } from "../../contexts/TiBookLanguageContext";
import { fetchMyStatement, GuestStatement } from "../../util/guestStatementOperations";
import { dollars } from "../../util/guestStatementText";
import { printInPlace, PRINT_ROOT_ID } from "../../util/printInPlace";

interface YearStatementPanelProps {
  hostId: string;
  phone: string;
  // yyyy-MM-dd first nights of the guest's stays, to offer only years they
  // actually stayed in (plus this one, which a guest most often asks about).
  stayDates: string[];
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

// A guest's own bill for a year, the one Alaa asked the host to text her.
// Collapsed until opened, and fetched only then: most visits never need it.
// The numbers come from the same server code TiMag's "Guest bills" uses, so
// what the guest reads here is what the host would send.
const YearStatementPanel = ({ hostId, phone, stayDates }: YearStatementPanelProps) => {
  const { theme } = useTiBookTheme();
  const { t, fmtDate } = useTiBookLang();
  const thisYear = new Date().getFullYear();

  const years = useMemo(() => {
    const ys = new Set<number>([thisYear]);
    for (const d of stayDates) {
      const y = Number(String(d).slice(0, 4));
      if (y >= 2015 && y <= thisYear + 1) ys.add(y);
    }
    return [...ys].sort((a, b) => b - a);
  }, [stayDates, thisYear]);

  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(thisYear);
  const [statement, setStatement] = useState<GuestStatement | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open || !phone.trim()) return;
    let live = true;
    setLoading(true);
    setError(false);
    fetchMyStatement(hostId, phone.trim(), year)
      .then((s) => live && setStatement(s))
      .catch(() => live && (setStatement(null), setError(true)))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [open, hostId, phone, year]);

  // Dates are keyed by UTC day (CLAUDE.md); parseISO of a bare yyyy-MM-dd is
  // local midnight of that same day, so the label never slips a day.
  const range = (start: string, checkout: string) =>
    `${fmtDate(parseISO(start), "MMM d")} – ${fmtDate(parseISO(checkout), "MMM d, yyyy")}`;
  const nightsLabel = (n: number) => (n === 1 ? t("{n} night", { n }) : t("{n} nights", { n }));

  const empty = statement && statement.stays.length === 0 && statement.charges.length === 0 && statement.credits.length === 0;

  const printIt = () => {
    if (!statement) return;
    const s = statement;
    const rows: string[] = [];
    for (const st of s.stays) {
      rows.push(`<tr><td>${esc(range(st.start, st.checkout))}<br><small>${esc(st.room)} · ${esc(nightsLabel(st.nights))}${st.status === "reserved" ? ` · ${esc(t("Held, not paid yet"))}` : ""}</small></td><td>${esc(dollars(st.nightsAmount))}</td></tr>`);
      for (const f of st.fees) rows.push(`<tr><td>&nbsp;&nbsp;${esc(f.label)}</td><td>${esc(dollars(f.amount))}</td></tr>`);
    }
    for (const c of s.charges) {
      rows.push(`<tr><td>${esc(fmtDate(parseISO(c.date), "MMM d, yyyy"))} · ${esc(c.label)}${c.paid ? "" : ` · ${esc(t("Not paid yet"))}`}</td><td>${esc(dollars(c.amount))}</td></tr>`);
    }
    for (const c of s.credits) {
      rows.push(`<tr><td>${esc(t("Credit used"))}${c.note ? ` (${esc(c.note)})` : ""}</td><td>${esc(dollars(-c.amount))}</td></tr>`);
    }
    const title = t("Your bill for {year}", { year: s.year });
    // Printed in place (util/printInPlace): a new window throws a guest who
    // installed TiBook out of the app into a blank tab, and nothing prints.
    const R = `#${PRINT_ROOT_ID}`;
    const css = `${R}{font-family:system-ui,sans-serif;max-width:560px;margin:32px auto;color:#222}${R} td{padding:6px 0;vertical-align:top}${R} td:last-child{text-align:right;white-space:nowrap}${R} table{width:100%;border-collapse:collapse}${R} tfoot td{border-top:1px solid #999;font-weight:700}${R} small{color:#666}`;
    const bodyHtml = `<h2>${esc(title)}</h2><p>${esc(s.guestName)}</p><table><tbody>${rows.join("")}</tbody>
<tfoot><tr><td>${esc(t("Total for {year}", { year: s.year }))}</td><td>${esc(dollars(s.totals.total))}</td></tr>${s.totals.toPay > 0 ? `<tr><td>${esc(t("Still to pay"))}</td><td>${esc(dollars(s.totals.toPay))}</td></tr>` : ""}</tfoot></table>`;
    printInPlace({ title, css, bodyHtml });
  };

  return (
    <div className={`rounded-xl border mt-3 ${theme.tagBg} ${theme.tagBorder}`}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="w-full flex items-center justify-between px-3 py-2">
        <span className="flex items-center gap-2">
          <svg className={`w-3.5 h-3.5 shrink-0 ${theme.textPrimary}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 14h6m-6-4h6M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3z" />
          </svg>
          <span className={`text-[11px] font-semibold ${theme.textPrimary}`}>{t("Your bill by year")}</span>
        </span>
        <svg className={`w-3.5 h-3.5 ${theme.surfaceMuted2} transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="px-3 pb-3 flex flex-col gap-2">
          {years.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {years.map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setYear(y)}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${y === year ? `text-white ${theme.btn} border-transparent` : `${theme.surface} ${theme.line} ${theme.surfaceMuted}`}`}
                >
                  {y}
                </button>
              ))}
            </div>
          )}

          {loading ? (
            <p className={`text-xs ${theme.surfaceMuted2}`}>{t("Loading your bill…")}</p>
          ) : error ? (
            <p className={`text-xs ${theme.alertText2}`}>{t("We couldn't load your bill. Please try again.")}</p>
          ) : !statement || empty ? (
            <p className={`text-xs ${theme.surfaceMuted2}`}>{t("No stays with us in {year}.", { year })}</p>
          ) : (
            <>
              <div className="flex flex-col gap-1.5">
                {statement.stays.map((st) => (
                  <div key={st.start + st.room} className="flex flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <span className={`text-xs ${theme.surfaceText}`}>
                        {range(st.start, st.checkout)}
                        <span className={`block text-[11px] ${theme.surfaceMuted2}`}>
                          {st.room} · {nightsLabel(st.nights)}
                          {st.nights < st.stayNights && ` · ${t("{n} of {m} nights in {year}", { n: st.nights, m: st.stayNights, year: statement.year })}`}
                        </span>
                        {st.status === "reserved" && (
                          <span className={`block text-[11px] font-semibold ${theme.warmText}`}>{t("Held, not paid yet")}</span>
                        )}
                      </span>
                      <span className={`text-xs font-semibold ${theme.surfaceText}`}>{dollars(st.nightsAmount)}</span>
                    </div>
                    {st.fees.map((f) => (
                      <div key={f.label} className="flex justify-between pl-3">
                        <span className={`text-[11px] ${theme.surfaceMuted}`}>{f.label}</span>
                        <span className={`text-[11px] ${theme.surfaceMuted}`}>{dollars(f.amount)}</span>
                      </div>
                    ))}
                  </div>
                ))}
                {statement.charges.map((c, i) => (
                  <div key={`c${i}`} className="flex items-start justify-between gap-2">
                    <span className={`text-xs ${theme.surfaceText}`}>
                      {c.label}
                      <span className={`block text-[11px] ${theme.surfaceMuted2}`}>
                        {fmtDate(parseISO(c.date), "MMM d, yyyy")}
                        {!c.paid && ` · ${t("Not paid yet")}`}
                      </span>
                    </span>
                    <span className={`text-xs font-semibold ${theme.surfaceText}`}>{dollars(c.amount)}</span>
                  </div>
                ))}
                {statement.credits.map((c, i) => (
                  <div key={`r${i}`} className="flex items-start justify-between gap-2">
                    <span className={`text-xs ${theme.surfaceText}`}>
                      {t("Credit used")}
                      {c.note && <span className={`block text-[11px] ${theme.surfaceMuted2}`}>{c.note}</span>}
                    </span>
                    <span className={`text-xs font-semibold ${theme.surfaceText}`}>{dollars(-c.amount)}</span>
                  </div>
                ))}
              </div>

              <div className={`flex justify-between border-t ${theme.surfaceBorder} pt-2`}>
                <span className={`text-sm font-bold ${theme.textPrimary}`}>{t("Total for {year}", { year: statement.year })}</span>
                <span className={`text-sm font-bold ${theme.textPrimary}`}>{dollars(statement.totals.total)}</span>
              </div>
              {statement.totals.toPay > 0 && (
                <div className="flex justify-between">
                  <span className={`text-xs font-semibold ${theme.warmText}`}>{t("Still to pay")}</span>
                  <span className={`text-xs font-semibold ${theme.warmText}`}>{dollars(statement.totals.toPay)}</span>
                </div>
              )}

              <button
                type="button"
                onClick={printIt}
                className={`self-start rounded-full border px-3 py-1.5 text-xs font-semibold ${theme.tagBorder} ${theme.surface} ${theme.textPrimary}`}
              >
                {t("Print or save as PDF")}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default YearStatementPanel;
