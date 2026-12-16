import axios from "axios";
import { getToken } from "./authSession";

const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";

// A guest's year with the house — stays, charges, credits used, the total.
// Worked out on the server (backend util/guestStatement) so TiMag and TiBook
// read the same numbers; see there for the money rules.

export interface StatementStay {
  start: string; // yyyy-MM-dd, first night of the whole stay
  checkout: string; // yyyy-MM-dd
  room: string;
  stayNights: number;
  nights: number; // of those, the nights in the statement's year
  nightsAmount: number;
  fees: { label: string; amount: number }[];
  total: number;
  status: "confirmed" | "reserved";
}

/** One month, all added up — see backend util/guestStatement StatementMonth. */
export interface StatementMonth {
  month: string; // yyyy-MM
  nights: number;
  stays: number; // nights at their prices + fees of stays starting this month
  charges: number;
  credits: number; // positive, taken off
  total: number;
  toPay: number;
}

export interface GuestStatement {
  year: number;
  guestName: string;
  stays: StatementStay[];
  charges: { date: string; label: string; note: string; amount: number; paid: boolean }[];
  credits: { usedOn: string; note: string; amount: number }[];
  /** Missing only from a server older than the monthly bill. */
  months?: StatementMonth[];
  /** Credits the guest has not used yet: theirs, but not in the total. Missing from an older server. */
  unusedCredits?: { givenOn: string; note: string; amount: number }[];
  nights: number;
  totals: { stays: number; charges: number; credits: number; total: number; toPay: number };
}

export interface StatementRow {
  guestId: string;
  name: string;
  phone: string;
  nights: number;
  total: number;
  toPay: number;
}

const authed = () => ({ headers: { Authorization: `Bearer ${getToken()}` } });

// CloudFront answers some failures with index.html and a 200 (see
// authenticateJWT), so the shape is checked rather than trusted.
const isStatement = (d: any): d is GuestStatement => !!d && Array.isArray(d.stays) && typeof d.totals?.total === "number";

/* ---- TiMag: the host, any guest ---- */

export const fetchYearStatements = async (year: number): Promise<StatementRow[]> => {
  const response = await axios.get(`${BACKEND_ENDPOINT}/guest-statement-host`, { params: { year }, ...authed() });
  if (!Array.isArray(response.data)) throw new Error("The list did not come back");
  return response.data;
};

export const fetchGuestStatement = async (guestId: string, year: number): Promise<GuestStatement> => {
  const response = await axios.get(`${BACKEND_ENDPOINT}/guest-statement-host/${guestId}`, { params: { year }, ...authed() });
  if (!isStatement(response.data)) throw new Error("The statement did not come back");
  return response.data;
};

/* ---- TiBook: the guest, by their phone. No token. ---- */

export const fetchMyStatement = async (host: string, phone: string, year: number): Promise<GuestStatement | null> => {
  const response = await axios.post(`${BACKEND_ENDPOINT}/guest-statement/mine`, { host, phone, year });
  if (response.data === null || response.data === "") return null;
  if (!isStatement(response.data)) throw new Error("The statement did not come back");
  return response.data;
};
