import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useTiBookTheme } from "../../contexts/TiBookThemeContext";
import { useTiBookLang } from "../../contexts/TiBookLanguageContext";
import { fetchMyStatement, GuestStatement } from "../../util/guestStatementOperations";
import { printInPlace } from "../../util/printInPlace";
import { SHEET_CSS, statementSheetHtml } from "../../util/statementSheet";

interface YearBillModalProps {
  hostId: string;
  phone: string;
  // yyyy-MM-dd first nights of the guest's stays, to offer only years they
  // actually stayed in (plus this one, which a guest most often asks about).
  stayDates: string[];
  onClose: () => void;
}

// A guest's own bill for a year, the one Alaa asked the host to text him.
// The numbers come from the same server code TiMag's "Guest bills" uses, and
// it shows the SAME statement sheet TiMag shows (util/statementSheet), in the
// guest's language — it used to be a plain list of every stay, "plain and no
// taste", and the host wanted the guest's bill to match TiMag's (2026-12-16).
//
// Its own window, popped over Your Bookings from a button in its title row.
// It started as a fold at the bottom of Your Bookings, which the host turned
// down the same day: that sheet "is already overcrowded", and a bill folded
// in under the stays was a bill nobody found.
const YearBillModal = ({ hostId, phone, stayDates, onClose }: YearBillModalProps) => {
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

  const [year, setYear] = useState(thisYear);
  const [statement, setStatement] = useState<GuestStatement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  // Off by default, as in TiMag: the months are the bill, the stays the detail.
  const [everyStay, setEveryStay] = useState(false);

  useEffect(() => {
    if (!phone.trim()) return;
    let live = true;
    setLoading(true);
    setError(false);
    fetchMyStatement(hostId, phone.trim(), year)
      .then((s) => live && setStatement(s))
      .catch(() => live && (setStatement(null), setError(true)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [hostId, phone, year]);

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

  const ready = !loading && !error && statement && !empty;

  // Portalled to <body>, above Your Bookings (z-50), which stays open beneath:
  // closing the bill puts the guest back where they were.
  return createPortal(
    <div className="tibook-type fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4">
      <div className={`absolute inset-0 ${theme.scrim}`} onPointerDown={onClose} />
      <div
        className={`relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl ${theme.surface} shadow-xl`}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className={`flex items-center gap-2 border-b px-4 py-3 ${theme.surfaceBorder}`}>
          <svg className={`h-4 w-4 shrink-0 ${theme.textPrimary}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 14h6m-6-4h6M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3z" />
          </svg>
          <span className={`min-w-0 flex-1 truncate text-sm font-bold ${theme.textPrimary}`}>{t("Your bill by year")}</span>
          <button type="button" onClick={onClose} aria-label={t("Close")} className={`${theme.surfaceMuted2} ${theme.mutedHover} text-xl leading-none`}>
            ×
          </button>
        </div>

        <div className={`flex flex-wrap items-center gap-1.5 border-b px-4 py-2 ${theme.surfaceBorder}`}>
          {years.length > 1 &&
            years.map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => setYear(y)}
                className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${y === year ? `text-white ${theme.btn} border-transparent` : `${theme.surface} ${theme.line} ${theme.surfaceMuted}`}`}
              >
                {y}
              </button>
            ))}
          {ready && (
            <label
              className={`ml-auto flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${theme.tagBorder} ${theme.surface} ${theme.textPrimary}`}
            >
              <input type="checkbox" checked={everyStay} onChange={(e) => setEveryStay(e.target.checked)} className="h-3.5 w-3.5" />
              {t("Every stay")}
              <span className={`font-normal ${theme.surfaceMuted2}`}>({statement.stays.length})</span>
            </label>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {loading ? (
            <p className={`py-6 text-center text-sm ${theme.surfaceMuted2}`}>{t("Loading your bill…")}</p>
          ) : error ? (
            <p className={`py-6 text-center text-sm ${theme.alertText2}`}>{t("We couldn't load your bill. Please try again.")}</p>
          ) : !ready ? (
            <p className={`py-6 text-center text-sm ${theme.surfaceMuted2}`}>{t("No stays with us in {year}.", { year })}</p>
          ) : (
            // The statement exactly as it prints — the one TiMag shows.
            <div
              className="overflow-hidden rounded-xl border border-gray-200 shadow-sm"
              dangerouslySetInnerHTML={{ __html: `<style>${SHEET_CSS}</style>${sheet}` }}
            />
          )}
        </div>

        {ready && (
          <div className={`border-t px-4 py-3 ${theme.surfaceBorder}`}>
            <button
              type="button"
              onClick={printIt}
              className={`w-full rounded-full px-4 py-2.5 text-sm font-bold text-white ${theme.btn} ${theme.btnHover}`}
            >
              {t("Print or save as PDF")}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};

export default YearBillModal;
