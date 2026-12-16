import { useEffect, useMemo, useState } from "react";
import { useTiBookTheme } from "../../contexts/TiBookThemeContext";
import { useTiBookLang } from "../../contexts/TiBookLanguageContext";
import { fetchMyStatement, GuestStatement } from "../../util/guestStatementOperations";
import { printInPlace } from "../../util/printInPlace";
import { SHEET_CSS, statementSheetHtml } from "../../util/statementSheet";

interface YearStatementPanelProps {
  hostId: string;
  phone: string;
  // yyyy-MM-dd first nights of the guest's stays, to offer only years they
  // actually stayed in (plus this one, which a guest most often asks about).
  stayDates: string[];
}

// A guest's own bill for a year, the one Alaa asked the host to text her.
// Collapsed until opened, and fetched only then: most visits never need it.
// The numbers come from the same server code TiMag's "Guest bills" uses, so
// what the guest reads here is what the host would send.
//
// It shows the SAME statement sheet TiMag shows (util/statementSheet), in the
// guest's language. It used to be its own plain list of every stay — "plain and
// no taste", and the host wanted the guest's bill to match TiMag's (2026-12-16).
const YearStatementPanel = ({ hostId, phone, stayDates }: YearStatementPanelProps) => {
  const { theme } = useTiBookTheme();
  const { t, fmtDate, lang } = useTiBookLang();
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
  // Off by default, as in TiMag: the months are the bill, the stays the detail.
  const [everyStay, setEveryStay] = useState(false);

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

  const empty = statement && statement.stays.length === 0 && statement.charges.length === 0 && statement.credits.length === 0;

  // `t` and `fmtDate` read the current language but are the same functions
  // in every language, so `lang` is what tells the sheet to redraw.
  const sheet = useMemo(
    () => (statement ? statementSheetHtml(statement, { everyStay, t, fmt: fmtDate }) : ""),
    [statement, everyStay, t, fmtDate, lang],
  );

  // Printed in place (util/printInPlace): a new window throws a guest who
  // installed TiBook out of the app into a blank tab, and nothing prints.
  const printIt = () => {
    if (!statement) return;
    printInPlace({ title: t("Your bill for {year}", { year: statement.year }), css: SHEET_CSS, bodyHtml: sheet });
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
              <label className={`flex cursor-pointer items-center gap-2 self-start rounded-full border px-3 py-1.5 text-xs font-semibold ${theme.tagBorder} ${theme.surface} ${theme.textPrimary}`}>
                <input type="checkbox" checked={everyStay} onChange={(e) => setEveryStay(e.target.checked)} className="h-3.5 w-3.5" />
                {t("Every stay")}
                <span className={`font-normal ${theme.surfaceMuted2}`}>({statement.stays.length})</span>
              </label>
              {/* The statement exactly as it prints — the one TiMag shows. */}
              <div
                className="overflow-hidden rounded-xl border border-gray-200 shadow-sm"
                dangerouslySetInnerHTML={{ __html: `<style>${SHEET_CSS}</style>${sheet}` }}
              />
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
