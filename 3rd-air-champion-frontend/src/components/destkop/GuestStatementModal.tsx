import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { FaChevronLeft, FaChevronRight } from "react-icons/fa";
import {
  fetchGuestStatement,
  fetchYearStatements,
  GuestStatement,
  StatementRow,
} from "../../util/guestStatementOperations";
import { composeStatementText, dollars } from "../../util/guestStatementText";
import { printInPlace } from "../../util/printInPlace";
import { SHEET_CSS, statementSheetHtml } from "../../util/statementSheet";

// A guest's year with the house, for the host to read and send (Money →
// Guest bills). Alaa texted on 2026-12-16 "Can you send me my bills in
// 2026 — the total", and the only way to answer was twelve months of the
// filtered calendar and a calculator.
//
// Self-contained like TiBook visitors: the server takes the house from the
// token, and works the numbers out itself (backend util/guestStatement) so this
// screen and the guest's own TiBook can never disagree.
//
// Sending stays the host's: "Text" opens the phone's Messages with the
// statement written in, and nothing goes until the host presses send there.

interface GuestStatementModalProps {
  onClose: () => void;
  // Who signs the text — the host, or the cohost who is signed in.
  senderName?: string;
}

const THIS_YEAR = new Date().getFullYear();

// Printed in place (util/printInPlace): a new window closed TiMag on the
// host's phone. The sheet printed is the one on screen (util/statementSheet).
const printStatement = (s: GuestStatement, everyStay: boolean) =>
  printInPlace({
    title: `${s.guestName} — ${s.year} statement`,
    css: SHEET_CSS,
    bodyHtml: statementSheetHtml(s, { everyStay }),
  });

const GuestStatementModal = ({ onClose, senderName }: GuestStatementModalProps) => {
  const [year, setYear] = useState(THIS_YEAR);
  const [rows, setRows] = useState<StatementRow[] | null>(null);
  const [listError, setListError] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<StatementRow | null>(null);
  const [statement, setStatement] = useState<GuestStatement | null>(null);
  const [statementError, setStatementError] = useState("");
  const [note, setNote] = useState("");
  // Off by default: the months are the bill; every stay is for a guest who
  // asks for the detail (a regular's year is dozens of stays).
  const [everyStay, setEveryStay] = useState(false);

  useEffect(() => {
    let live = true;
    setRows(null);
    setListError("");
    fetchYearStatements(year)
      .then((r) => live && setRows(r))
      .catch(() => live && setListError("The guests didn't load. Check the connection and try again."));
    return () => {
      live = false;
    };
  }, [year]);

  useEffect(() => {
    if (!picked) return;
    let live = true;
    setStatement(null);
    setStatementError("");
    setNote("");
    fetchGuestStatement(picked.guestId, year)
      .then((s) => live && setStatement(s))
      .catch(() => live && setStatementError("The statement didn't load. Try again in a moment."));
    return () => {
      live = false;
    };
  }, [picked, year]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    return (rows ?? []).filter(
      (r) => !q || r.name.toLowerCase().includes(q) || (digits.length >= 3 && r.phone.replace(/\D/g, "").includes(digits)),
    );
  }, [rows, query]);

  const text = statement ? composeStatementText(statement, senderName, everyStay) : "";
  const sheet = useMemo(
    () => (statement ? `<style>${SHEET_CSS}</style>${statementSheetHtml(statement, { everyStay })}` : ""),
    [statement, everyStay],
  );
  const firstName = picked?.name.trim().split(/\s+/)[0] ?? "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setNote("Copied. Paste it wherever you're writing to them.");
    } catch {
      setNote("Couldn't copy here. Use Text instead, or select the text below.");
    }
  };

  return createPortal(
    <div className="modal-type fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-3" onClick={onClose}>
      <div
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
          <div>
            <h2 className="text-base font-bold text-gray-900">🧾 Guest bills</h2>
            <p className="text-xs text-gray-500">A guest's stays and total for a year, ready to send</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-xl leading-none text-gray-400 hover:bg-gray-100"
          >
            &times;
          </button>
        </div>

        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 px-4 py-2">
          <button
            type="button"
            onClick={() => setYear((y) => y - 1)}
            aria-label="Previous year"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-200"
          >
            <FaChevronLeft />
          </button>
          <span className="text-sm font-semibold text-gray-800">{year}</span>
          <button
            type="button"
            onClick={() => setYear((y) => y + 1)}
            disabled={year >= THIS_YEAR + 1}
            aria-label="Next year"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-200 disabled:opacity-30"
          >
            <FaChevronRight />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {picked ? (
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => setPicked(null)}
                className="self-start text-xs font-semibold text-emerald-700 hover:underline"
              >
                ← All guests in {year}
              </button>
              {statementError && <p className="text-sm text-rose-600">{statementError}</p>}
              {!statement && !statementError && <p className="text-sm text-gray-400">Adding up {picked.name}'s {year}…</p>}
              {statement && (
                <>
                  <label className="flex cursor-pointer items-center gap-2 self-start rounded-full border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50">
                    <input
                      type="checkbox"
                      checked={everyStay}
                      onChange={(e) => setEveryStay(e.target.checked)}
                      className="h-4 w-4 accent-emerald-600"
                    />
                    Every stay
                    <span className="text-xs font-normal text-gray-400">({statement.stays.length})</span>
                  </label>
                  {/* The bill exactly as it prints and as the guest gets it. */}
                  <div
                    className="overflow-hidden rounded-xl border border-gray-200 shadow-sm"
                    dangerouslySetInnerHTML={{ __html: sheet }}
                  />
                  <div className="flex flex-wrap gap-2">
                    {picked.phone && (
                      <a
                        href={`sms:${picked.phone}?&body=${encodeURIComponent(text)}`}
                        className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                      >
                        Text {firstName || "guest"}
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={copy}
                      className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      Copy text
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        printStatement(statement, everyStay);
                      }}
                      className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      Print or save as PDF
                    </button>
                  </div>
                  {note && <p className="text-xs text-gray-500">{note}</p>}
                  <p className="text-[11px] text-gray-400">
                    Text opens your Messages with this written in. Nothing goes until you press send there.
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Find a guest by name or phone"
                className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm focus:border-gray-400 focus:outline-none"
              />
              {listError && <p className="text-sm text-rose-600">{listError}</p>}
              {!rows && !listError && <p className="text-sm text-gray-400">Looking through {year}…</p>}
              {rows && shown.length === 0 && (
                <p className="py-4 text-center text-sm text-gray-400">
                  {rows.length === 0 ? `No guest stays or charges in ${year}.` : "No guest by that name in this year."}
                </p>
              )}
              <ul className="flex flex-col divide-y divide-gray-100">
                {shown.map((r) => (
                  <li key={r.guestId}>
                    <button
                      type="button"
                      onClick={() => setPicked(r)}
                      className="flex w-full items-center justify-between gap-3 px-1 py-2 text-left hover:bg-gray-50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-gray-800">{r.name}</span>
                        <span className="block text-xs text-gray-500">
                          {r.nights} night{r.nights === 1 ? "" : "s"}
                          {r.toPay > 0 ? ` · ${dollars(r.toPay)} still to pay` : ""}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold text-gray-900">{dollars(r.total)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default GuestStatementModal;
