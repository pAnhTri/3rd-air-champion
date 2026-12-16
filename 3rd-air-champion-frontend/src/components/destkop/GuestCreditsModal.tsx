import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { guestType } from "../../util/types/guestType";
import GuestCreditBox from "../shared/GuestCreditBox";

// Guest credit — money the house owes a guest — straight from TT's box
// (host, 2026-12-16: "add in ask TT: credit … and it will bring the credit
// modal"). Credits live on the guest (util/guestCredit), and until now the only
// way in was Manage guest → that guest → edit → scroll to Credit.
//
// Pick a guest, get the SAME GuestCreditBox the guest editor shows — give,
// edit, mark used — so the two places can never behave differently.
//
// Laid out like Guest bills for a phone with the keyboard up: hung from the
// top, the search right under a one-row header, so matches show above the
// keyboard; Enter opens the guest when only one matches.

interface GuestCreditsModalProps {
  guests: guestType[];
  onClose: () => void;
}

const GuestCreditsModal = ({ guests, onClose }: GuestCreditsModalProps) => {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<guestType | null>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    return guests
      // The AirBnB placeholder stands for every AirBnB stay, not a person, and
      // the credit routes refuse it (backend guestRoute).
      .filter((g) => g.name.trim().toLowerCase() !== "airbnb")
      .filter(
        (g) =>
          !q ||
          g.name.toLowerCase().includes(q) ||
          (g.alias ?? "").toLowerCase().includes(q) ||
          (digits.length >= 3 && (g.phone ?? "").replace(/\D/g, "").includes(digits)),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [guests, query]);

  return createPortal(
    <div
      className="modal-type fixed inset-0 z-[80] flex items-start justify-center bg-black/50 p-2 pt-3 sm:items-center sm:p-3"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-gray-100 py-1.5 pl-4 pr-1.5">
          <h2 className="min-w-0 flex-1 truncate text-sm font-bold text-gray-900">
            {picked ? picked.name : "💵 Guest credit"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-xl leading-none text-gray-400 hover:bg-gray-100"
          >
            &times;
          </button>
        </div>

        {!picked && (
          <div className="border-b border-gray-100 px-3 py-2">
            <input
              type="search"
              value={query}
              autoFocus
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && shown.length === 1 && setPicked(shown[0])}
              enterKeyHint="search"
              placeholder="Find a guest by name or phone"
              className="w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm focus:border-gray-400 focus:outline-none"
            />
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
          {picked ? (
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => setPicked(null)}
                className="self-start text-xs font-semibold text-emerald-700 hover:underline"
              >
                ← All guests
              </button>
              <GuestCreditBox guestId={picked.id} />
            </div>
          ) : shown.length === 0 ? (
            <p className="py-4 text-center text-sm text-gray-400">No guest by that name.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-gray-100">
              {shown.map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    onClick={() => setPicked(g)}
                    className="flex w-full items-center justify-between gap-3 px-1 py-2 text-left hover:bg-gray-50"
                  >
                    <span className="min-w-0 truncate text-sm font-medium text-gray-800">{g.name}</span>
                    {g.phone && <span className="shrink-0 text-xs text-gray-400">{g.phone}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default GuestCreditsModal;
