import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { HOUSE_TIME_ZONE } from "./houseNights";
import { cancellationDeadlineLines, cancellationDeadlines } from "../shared/generated/util/cancellationPolicy";
import { priceRangeOf } from "../shared/generated/util/priceRange";

// What a stay at the house costs and until when it can be cancelled, as an
// agent compares stays: numbers and dates, not sentences to parse.
//
// Anh-Tuan asked (2026-12-17) for TiBook to be found and compared by a guest's
// assistant the way an Airbnb listing is. An assistant comparing two listings
// lines up a nightly price and a "free cancellation until" date; "flexible
// within $55–$65" and "up to 7 days before check-in" leave it the sums, which
// it does badly across a month end or a time zone. The connector
// (route/assistantRoute) and the public JSON API (route/publicApiRoute) both
// answer from here, so the two cannot quote a guest different deadlines.

/** "Sun, Jan 24, 2027": the year too, since a stay can be up to a year out. */
export const dayWithYear = (key: string) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

/**
 * The last second of a house day as an ISO time with its offset, e.g.
 * 2027-01-24T23:59:59-08:00. The offset is said because a deadline read in
 * the guest's own zone would be hours early or late (cancellationPolicy).
 */
export const endOfHouseDay = (key: string) =>
  formatInTimeZone(fromZonedTime(`${key}T23:59:59`, HOUSE_TIME_ZONE), HOUSE_TIME_ZONE, "yyyy-MM-dd'T'HH:mm:ssXXX");

export interface StayCancellation {
  full_refund_until: string;
  full_refund_until_time: string;
  half_refund_until: string | null;
  half_refund_until_time: string | null;
  refund_if_cancelled_today: "full" | "half" | "none";
  time_zone: string;
  in_words: string;
}

/**
 * The deadlines for a stay starting `checkIn`, or null while the host has not
 * set a policy: no deadline is better than a made-up one.
 */
export const stayCancellation = (
  host: { cancellationFullRefundDays?: number | null; cancellationHalfRefundDays?: number | null },
  checkIn: string,
  today: string,
): StayCancellation | null => {
  const full = host.cancellationFullRefundDays;
  const half = host.cancellationHalfRefundDays;
  if (full == null || half == null) return null;
  const d = cancellationDeadlines(checkIn, today, full, half);
  return {
    full_refund_until: d.fullRefundUntil,
    full_refund_until_time: endOfHouseDay(d.fullRefundUntil),
    half_refund_until: d.halfRefundUntil,
    half_refund_until_time: d.halfRefundUntil ? endOfHouseDay(d.halfRefundUntil) : null,
    refund_if_cancelled_today: d.today,
    time_zone: HOUSE_TIME_ZONE,
    in_words: cancellationDeadlineLines(d, half, dayWithYear).join(" "),
  };
};

/** The range a stranger is quoted, per night and for the whole stay, in USD. */
export const stayPrice = (roomRate: number, nights: number) => {
  const r = priceRangeOf(roomRate);
  if (!r) return null;
  // Rounded to cents for the same reason priceRangeOf rounds.
  const times = (x: number) => Math.round(x * nights * 100) / 100;
  return {
    currency: "USD",
    per_night: { min: r.min, max: r.max },
    whole_stay: { min: times(r.min), max: times(r.max), nights },
    note: "A range, not a quote: the host texts the exact price, which falls inside it.",
  };
};
