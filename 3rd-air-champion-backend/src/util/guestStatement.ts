import mongoose from "mongoose";
import Day from "../model/daySchema";
import Room from "../model/roomSchema";
import Guest from "../model/guestSchema";
import Charge from "../model/chargeSchema";
import { keyOf } from "./houseNights";

// A guest's year with the house, as one statement: every stay, every charge,
// every credit used, and the total.
//
// Alaa texted on 2026-12-16 "Can you send me my bills in 2026 — the total", and
// there was nowhere to get it. The monthly bill beside the filtered calendar
// (frontend util/guestBill) answers one month; a year meant twelve screens and a
// calculator. TiMag and TiBook both read THIS, so the host and the guest can
// never be quoting each other different numbers.
//
// The rules are the house's money rules, the same as the monthly bill:
//
// - A stay is written onto every night it covers, each night at its OWN price.
//   A night counts in the year it falls in, so a Dec 30 – Jan 2 stay is split
//   across the two statements exactly as the monthly bill splits it across two
//   months (host, 2026-10-07: "It should be 803").
// - Fees are per STAY but stored on every night: counted once, with the night
//   the stay starts, in that night's year. A negative fee is a discount.
// - Two bookings on the same room and night are a real, kept state (a cancelled
//   stay and the one that replaced it). Only the live one counts — the most
//   recently booked, the later in the array on a tie — as in guestBill and the
//   cleaning code, so a night is never billed twice, nor billed to the guest
//   whose stay was replaced.
// - A held (reserved) stay is owed, not paid. It is in the total, because it is
//   this year's bill, and in "still to pay", because nothing has arrived for it.
// - A $0 night is a family rate and a real $0 — never "missing".
// - Charges (util: chargeSchema — cancellation, damage …) count by their own
//   date; the unpaid ones are still to pay.
// - A credit the host marked USED in the year came off what the guest paid, so
//   it comes off the total. A credit not yet used is not money anybody paid, so
//   it stays out of the total — but it is still the guest's, so it is listed
//   beside it (unusedCredits), as TiBook shows it beside what they owe. Alaa's
//   $25 for the move to Chill (2026-12-05) was missing from the 2026 bill
//   altogether until then (host, 2026-12-16).
//
// Dates are yyyy-MM-dd strings by UTC day throughout — never through a local
// timezone, which moves a night across midnight and so across New Year.

export interface StatementFee {
  label: string;
  amount: number;
}

export interface StatementStay {
  /** First night of the whole stay, yyyy-MM-dd. */
  start: string;
  /** Check-out morning of the whole stay, yyyy-MM-dd. */
  checkout: string;
  room: string;
  /** Nights of the whole stay. */
  stayNights: number;
  /** Of those, the nights that fall in the statement's year. */
  nights: number;
  /** Those nights at their own prices. */
  nightsAmount: number;
  /** The stay's fees — only on the statement of the year the stay STARTS in. */
  fees: StatementFee[];
  total: number;
  status: "confirmed" | "reserved";
}

export interface StatementCharge {
  date: string;
  label: string;
  note: string;
  amount: number;
  paid: boolean;
}

export interface StatementCredit {
  usedOn: string;
  note: string;
  amount: number;
}

/**
 * One month of the year, all of it added up. A regular stays most weeks, so a
 * year listed stay by stay is dozens of rows and the guest gets lost before the
 * total (host, 2026-12-16: "The list is too long and the guest will get
 * lost"). The bill leads with these — twelve lines at most.
 *
 * Same rules as the monthly bill: each night in the month it falls in, a
 * stay's fees in the month the stay STARTS, a charge on its date, a credit on
 * the day it was used.
 */
export interface StatementMonth {
  /** yyyy-MM */
  month: string;
  nights: number;
  /** Nights at their own prices, plus the fees of stays starting this month. */
  stays: number;
  charges: number;
  /** Credits used, as a positive number taken off. */
  credits: number;
  /** stays + charges − credits. */
  total: number;
  /** Held nights (and their fees) and unpaid charges. */
  toPay: number;
}

export interface GuestStatement {
  year: number;
  guestName: string;
  stays: StatementStay[];
  charges: StatementCharge[];
  credits: StatementCredit[];
  /** Only the months with something in them, January first. */
  months: StatementMonth[];
  /** Credits given by the end of the year and not used yet: owed to the guest, not in the total. */
  unusedCredits: { givenOn: string; note: string; amount: number }[];
  nights: number;
  totals: {
    /** Every stay's total, held ones included. */
    stays: number;
    charges: number;
    /** Credits used, as a positive number taken off. */
    credits: number;
    /** stays + charges − credits. */
    total: number;
    /** Held stays and unpaid charges. */
    toPay: number;
  };
}

/** One booking on one night, as stored. */
export interface NightBooking {
  _id?: unknown;
  guest?: unknown;
  room?: unknown;
  price?: number;
  fees?: { label?: string; amount?: number }[];
  startDate?: Date | string | null;
  bookedOn?: string;
  reserved?: boolean;
}

export interface StatementInput {
  year: number;
  guestId: string;
  guestName: string;
  /** Every day this guest has a booking on — whole stays, not clipped to the year. */
  days: { date: Date | string; bookings: NightBooking[] }[];
  roomNames: Map<string, string>;
  charges: StatementCharge[];
  /** All the guest's credits; the ones used in the year are picked here. */
  credits: { amount: number; note?: string; used?: boolean; usedOn?: string; givenOn?: string }[];
}

const cents = (n: number) => Math.round(n * 100) / 100;
const idOf = (v: unknown): string => {
  if (v == null) return "";
  const nested = (v as any)?._id;
  return String(nested ?? v);
};
const DAY_MS = 86_400_000;
const nextKey = (key: string) => keyOf(new Date(Date.parse(`${key}T00:00:00Z`) + DAY_MS));

type Night = { key: string; price: number; startKey: string; fees: StatementFee[]; reserved: boolean };

export const buildGuestStatement = (input: StatementInput): GuestStatement => {
  const { year, guestId } = input;
  const yearPrefix = `${year}-`;

  // This guest's LIVE nights, per room and status.
  const byRoom = new Map<string, Night[]>();
  for (const day of input.days) {
    const key = keyOf(day.date);
    const live = new Map<string, NightBooking>();
    for (const b of day.bookings ?? []) {
      const room = idOf(b.room);
      if (!room) continue;
      const held = live.get(room);
      if (!held || (b.bookedOn ?? "") >= (held.bookedOn ?? "")) live.set(room, b);
    }
    for (const [room, b] of live) {
      if (idOf(b.guest) !== guestId) continue;
      const list = byRoom.get(room) ?? [];
      list.push({
        key,
        price: Number(b.price) || 0,
        startKey: b.startDate ? keyOf(b.startDate) : "",
        fees: (b.fees ?? []).map((f) => ({ label: String(f.label ?? ""), amount: Number(f.amount) || 0 })),
        reserved: !!b.reserved,
      });
      byRoom.set(room, list);
    }
  }

  // Nights into stays: a new stay on a gap, on a change of start date (two
  // stays back to back in one room), or on a change between held and confirmed
  // — so each stay is wholly one or the other, as calendarBookingsByGuest has it.
  const stays: StatementStay[] = [];
  const monthMap = new Map<string, StatementMonth>();
  const monthOf = (key: string) => {
    const month = key.slice(0, 7);
    let m = monthMap.get(month);
    if (!m) monthMap.set(month, (m = { month, nights: 0, stays: 0, charges: 0, credits: 0, total: 0, toPay: 0 }));
    return m;
  };
  for (const [room, nights] of byRoom) {
    nights.sort((a, b) => a.key.localeCompare(b.key));
    let i = 0;
    while (i < nights.length) {
      let j = i;
      while (
        j + 1 < nights.length &&
        nights[j + 1].key === nextKey(nights[j].key) &&
        nights[j + 1].reserved === nights[i].reserved &&
        nights[j + 1].startKey === nights[i].startKey
      )
        j++;
      const run = nights.slice(i, j + 1);
      i = j + 1;

      const inYear = run.filter((n) => n.key.startsWith(yearPrefix));
      if (inYear.length === 0) continue;
      const first = run[0];
      // The night the stay starts carries its fees. Where a stored start date
      // is missing (very old rows) the first night found stands in for it.
      const startKey = first.startKey || first.key;
      const feesHere = startKey.startsWith(yearPrefix) ? first.fees : [];
      const nightsAmount = cents(inYear.reduce((s, n) => s + n.price, 0));
      const feesSum = feesHere.reduce((s, f) => s + f.amount, 0);
      for (const n of inYear) {
        const m = monthOf(n.key);
        m.nights += 1;
        m.stays += n.price;
        if (n.reserved) m.toPay += n.price;
      }
      if (feesHere.length > 0) {
        const m = monthOf(startKey);
        m.stays += feesSum;
        if (first.reserved) m.toPay += feesSum;
      }
      stays.push({
        start: startKey,
        checkout: nextKey(run[run.length - 1].key),
        room: input.roomNames.get(room) ?? "Room",
        stayNights: run.length,
        nights: inYear.length,
        nightsAmount,
        fees: feesHere,
        total: cents(nightsAmount + feesSum),
        status: first.reserved ? "reserved" : "confirmed",
      });
    }
  }
  stays.sort((a, b) => a.start.localeCompare(b.start) || a.room.localeCompare(b.room));

  const charges = input.charges
    .filter((c) => c.date.startsWith(yearPrefix))
    .sort((a, b) => a.date.localeCompare(b.date));
  const credits = input.credits
    .filter((c) => c.used && (c.usedOn ?? "").startsWith(yearPrefix) && Number(c.amount) > 0)
    .map((c) => ({ usedOn: String(c.usedOn), note: String(c.note ?? ""), amount: cents(Number(c.amount)) }))
    .sort((a, b) => a.usedOn.localeCompare(b.usedOn));

  // Not used yet, and given by the year's end: a credit given in a later year
  // is not this year's to mention.
  const unusedCredits = input.credits
    .filter((c) => !c.used && Number(c.amount) > 0 && String(c.givenOn ?? "") <= `${year}-12-31`)
    .map((c) => ({ givenOn: String(c.givenOn ?? ""), note: String(c.note ?? ""), amount: cents(Number(c.amount)) }))
    .sort((a, b) => a.givenOn.localeCompare(b.givenOn));

  for (const c of charges) {
    const m = monthOf(c.date);
    m.charges += c.amount;
    if (!c.paid) m.toPay += c.amount;
  }
  for (const c of credits) monthOf(c.usedOn).credits += c.amount;
  const months = [...monthMap.values()]
    .map((m) => ({
      ...m,
      stays: cents(m.stays),
      charges: cents(m.charges),
      credits: cents(m.credits),
      total: cents(m.stays + m.charges - m.credits),
      toPay: cents(m.toPay),
    }))
    .sort((a, b) => a.month.localeCompare(b.month));

  const staysSum = cents(stays.reduce((s, x) => s + x.total, 0));
  const chargesSum = cents(charges.reduce((s, c) => s + c.amount, 0));
  const creditsSum = cents(credits.reduce((s, c) => s + c.amount, 0));
  const heldSum = stays.filter((s) => s.status === "reserved").reduce((s, x) => s + x.total, 0);
  const unpaidCharges = charges.filter((c) => !c.paid).reduce((s, c) => s + c.amount, 0);

  return {
    year,
    guestName: input.guestName,
    stays,
    charges,
    credits,
    months,
    unusedCredits,
    nights: stays.reduce((n, s) => n + s.nights, 0),
    totals: {
      stays: staysSum,
      charges: chargesSum,
      credits: creditsSum,
      total: cents(staysSum + chargesSum - creditsSum),
      toPay: cents(heldSum + unpaidCharges),
    },
  };
};

/** A year the statement can be asked for: a whole number, not absurd. */
export const statementYear = (raw: unknown, now = new Date()): number | null => {
  const y = Number(raw);
  const thisYear = now.getUTCFullYear();
  return Number.isInteger(y) && y >= 2015 && y <= thisYear + 1 ? y : null;
};

/**
 * Loads and builds one guest's statement. The guest must belong to `hostId`;
 * null when they do not.
 *
 * Days are loaded whole for this guest, not clipped to the year: a stay that
 * crosses New Year needs its other nights to know where it starts (and so
 * which year its fees belong to) and how long it is.
 */
export const loadGuestStatement = async (
  hostId: string,
  guestId: string,
  year: number,
): Promise<GuestStatement | null> => {
  if (!mongoose.isValidObjectId(hostId) || !mongoose.isValidObjectId(guestId)) return null;
  const guest: any = await Guest.findOne({ _id: guestId, host: hostId }).select("name credits").lean();
  if (!guest) return null;
  const [days, rooms, charges] = await Promise.all([
    Day.find({ "bookings.guest": guest._id }).select("date bookings").lean(),
    Room.find({ host: hostId }).select("_id name").lean(),
    Charge.find({ host: hostId, guest: guest._id, date: { $gte: `${year}-01-01`, $lte: `${year}-12-31` } }).lean(),
  ]);
  return buildGuestStatement({
    year,
    guestId: String(guest._id),
    guestName: guest.name,
    days: days as any[],
    roomNames: new Map((rooms as any[]).map((r) => [String(r._id), String(r.name ?? "")])),
    charges: (charges as any[]).map((c) => ({
      date: String(c.date),
      label: String(c.label ?? "Other"),
      note: String(c.note ?? ""),
      amount: Number(c.amount) || 0,
      paid: !!c.paid,
    })),
    credits: (guest.credits ?? []) as any[],
  });
};

/**
 * Every guest of the house with anything on a statement for the year — a stay,
 * a charge or a credit used — with their total, biggest first. TiMag lists them
 * so the host picks a guest from the ones the year is about, not from everyone
 * the house has ever had. The AirBnB placeholder is left out: AirBnB bills its
 * own guests and sends them their receipts.
 */
export const listYearStatements = async (hostId: string, year: number) => {
  if (!mongoose.isValidObjectId(hostId)) return [];
  const from = new Date(`${year}-01-01T00:00:00Z`);
  const until = new Date(`${year + 1}-01-01T00:00:00Z`);
  const host = new mongoose.Types.ObjectId(hostId);
  const guests: any[] = await Guest.find({ host, name: { $ne: "AirBnB" } }).select("_id name phone credits").lean();
  const ids = guests.map((g) => g._id);
  const withNights = await Day.distinct("bookings.guest", {
    date: { $gte: from, $lt: until },
    "bookings.guest": { $in: ids },
  });
  const withCharges = await Charge.distinct("guest", {
    host,
    guest: { $in: ids },
    date: { $gte: `${year}-01-01`, $lte: `${year}-12-31` },
  });
  const yearPrefix = `${year}-`;
  const active = new Set([...withNights, ...withCharges].map(String));
  for (const g of guests)
    if ((g.credits ?? []).some((c: any) => c.used && String(c.usedOn ?? "").startsWith(yearPrefix)))
      active.add(String(g._id));

  const rows = [];
  for (const g of guests) {
    if (!active.has(String(g._id))) continue;
    const s = await loadGuestStatement(hostId, String(g._id), year);
    if (!s || (s.stays.length === 0 && s.charges.length === 0 && s.credits.length === 0)) continue;
    rows.push({ guestId: String(g._id), name: g.name, phone: g.phone ?? "", nights: s.nights, total: s.totals.total, toPay: s.totals.toPay });
  }
  return rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
};
