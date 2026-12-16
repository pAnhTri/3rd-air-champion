import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { format, parseISO } from "date-fns";
import { FaChevronLeft, FaChevronRight } from "react-icons/fa";
import {
  fetchGuestStatement,
  fetchYearStatements,
  GuestStatement,
  StatementRow,
} from "../../util/guestStatementOperations";
import { composeStatementText, dollars, statementLines } from "../../util/guestStatementText";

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

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// A page of its own to print or save as a PDF — some guests need a document,
// not a text, for an employer or a tax return. Built from the same lines as the
// text, so the two say the same thing.
const openPrintable = (s: GuestStatement) => {
  const rows = statementLines(s)
    .map((l) => `<li>${escapeHtml(l.replace(/^\*\s*/, "").trim())}</li>`)
    .join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(
    `${s.guestName} — ${s.year} statement`,
  )}</title><style>
    body{font-family:system-ui,-apple-system,sans-serif;max-width:640px;margin:40px auto;padding:0 16px;color:#111}
    h1{font-size:20px;margin:0 0 4px} p{margin:4px 0;color:#444} ul{padding-left:18px;line-height:1.7}
    .total{font-size:18px;font-weight:700;margin-top:16px;color:#111}
  </style></head><body>
    <h1>TT House — statement for ${s.year}</h1>
    <p>${escapeHtml(s.guestName)}</p>
    <p>${s.nights} night${s.nights === 1 ? "" : "s"}</p>
    <ul>${rows || "<li>No stays this year.</li>"}</ul>
    <p class="total">Total for ${s.year}: ${escapeHtml(dollars(s.totals.total))}</p>
    ${s.totals.toPay > 0 ? `<p>Still to pay: ${escapeHtml(dollars(s.totals.toPay))}</p>` : ""}
    <p style="margin-top:24px">“Your comfort. Our mission.” — TT House's promise to you.</p>
  </body></html>`;
  const win = window.open("", "_blank");
  if (!win) return false;
  win.document.write(html);
  win.document.close();
  win.focus();
  win.print();
  return true;
};

const shortDate = (key: string, year: number) => {
  const d = parseISO(key);
  return format(d, d.getFullYear() === year ? "MMM d" : "MMM d, yyyy");
};

const GuestStatementModal = ({ onClose, senderName }: GuestStatementModalProps) => {
  const [year, setYear] = useState(THIS_YEAR);
  const [rows, setRows] = useState<StatementRow[] | null>(null);
  const [listError, setListError] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<StatementRow | null>(null);
  const [statement, setStatement] = useState<GuestStatement | null>(null);
  const [statementError, setStatementError] = useState("");
  const [note, setNote] = useState("");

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

  const text = statement ? composeStatementText(statement, senderName) : "";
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
              <div>
                <div className="text-lg font-bold text-gray-900">{picked.name}</div>
                {statement && (
                  <div className="text-xs text-gray-500">
                    {statement.nights} night{statement.nights === 1 ? "" : "s"} in {year}
                  </div>
                )}
              </div>
              {statementError && <p className="text-sm text-rose-600">{statementError}</p>}
              {!statement && !statementError && <p className="text-sm text-gray-400">Adding up {year}…</p>}
              {statement && (
                <>
                  <ul className="flex flex-col divide-y divide-gray-100 rounded-xl border border-gray-100">
                    {statement.stays.map((s) => (
                      <li key={`${s.start}${s.room}`} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
                        <div className="min-w-0">
                          <div className="font-medium text-gray-800">
                            {shortDate(s.start, year)} – {shortDate(s.checkout, year)} · {s.room}
                          </div>
                          <div className="text-xs text-gray-500">
                            {s.nights === s.stayNights
                              ? `${s.nights} night${s.nights === 1 ? "" : "s"}`
                              : `${s.nights} of ${s.stayNights} nights in ${year}`}
                            {s.fees.map((f) => ` · ${f.label || "Fee"} ${dollars(f.amount)}`).join("")}
                          </div>
                          {s.status === "reserved" && (
                            <span className="mt-0.5 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                              Held, not paid yet
                            </span>
                          )}
                        </div>
                        <div className="shrink-0 font-semibold text-gray-900">{dollars(s.total)}</div>
                      </li>
                    ))}
                    {statement.charges.map((c, i) => (
                      <li key={`c${i}`} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
                        <div className="min-w-0">
                          <div className="font-medium text-gray-800">
                            {shortDate(c.date, year)} · {c.label}
                          </div>
                          {(c.note || !c.paid) && (
                            <div className="text-xs text-gray-500">
                              {[c.note, c.paid ? "" : "not paid yet"].filter(Boolean).join(" · ")}
                            </div>
                          )}
                        </div>
                        <div className="shrink-0 font-semibold text-gray-900">{dollars(c.amount)}</div>
                      </li>
                    ))}
                    {statement.credits.map((c, i) => (
                      <li key={`r${i}`} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
                        <div className="min-w-0">
                          <div className="font-medium text-gray-800">{shortDate(c.usedOn, year)} · Credit used</div>
                          {c.note && <div className="text-xs text-gray-500">{c.note}</div>}
                        </div>
                        <div className="shrink-0 font-semibold text-emerald-700">{dollars(-c.amount)}</div>
                      </li>
                    ))}
                    {statement.stays.length + statement.charges.length + statement.credits.length === 0 && (
                      <li className="px-3 py-3 text-sm text-gray-400">Nothing in {year}.</li>
                    )}
                  </ul>
                  <div className="flex items-baseline justify-between rounded-xl bg-emerald-50 px-3 py-2">
                    <span className="text-sm font-semibold text-emerald-800">Total for {year}</span>
                    <span className="text-xl font-bold text-emerald-800">{dollars(statement.totals.total)}</span>
                  </div>
                  {statement.totals.toPay > 0 && (
                    <p className="text-xs text-amber-700">
                      {dollars(statement.totals.toPay)} of it is still to pay (held stays and unpaid charges).
                    </p>
                  )}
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
                        if (!openPrintable(statement)) setNote("The browser blocked the new page. Allow pop-ups for TiMag and try again.");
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
                  <pre className="whitespace-pre-wrap rounded-xl bg-gray-50 px-3 py-2 font-sans text-xs text-gray-700">{text}</pre>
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
