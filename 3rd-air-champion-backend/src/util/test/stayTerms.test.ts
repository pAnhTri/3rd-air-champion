import { dayWithYear, endOfHouseDay, stayCancellation, stayPrice } from "../stayTerms";

// The numbers an assistant compares TT House by (Anh-Tuan, 2026-12-17): a
// price per night and for the stay, and the cancellation deadline as a date
// and an exact moment. If one of these moves, the connector, the public API
// and the room pages all quote guests something new.

const HOST = { cancellationFullRefundDays: 7, cancellationHalfRefundDays: 3 };

describe("the cancellation deadline for a stay", () => {
  it("is a date, counted back from check-in, ending at midnight in Pacific time", () => {
    const c = stayCancellation(HOST, "2027-01-31", "2027-01-01")!;
    expect(c.full_refund_until).toBe("2027-01-24");
    expect(c.full_refund_until_time).toBe("2027-01-24T23:59:59-08:00");
    expect(c.half_refund_until).toBe("2027-01-28");
    expect(c.refund_if_cancelled_today).toBe("full");
    expect(c.time_zone).toBe("America/Los_Angeles");
    expect(c.in_words).toBe(
      "Free cancellation until the end of Sun, Jan 24, 2027 (Pacific time). 50% refund if cancelled by the end of Thu, Jan 28, 2027; no refund after that.",
    );
  });

  it("knows summer time", () => {
    expect(endOfHouseDay("2027-07-04")).toBe("2027-07-04T23:59:59-07:00");
  });

  it("says what cancelling today would get, once a deadline has passed", () => {
    expect(stayCancellation(HOST, "2027-01-31", "2027-01-26")!.refund_if_cancelled_today).toBe("half");
    const late = stayCancellation(HOST, "2027-01-31", "2027-01-30")!;
    expect(late.refund_if_cancelled_today).toBe("none");
    expect(late.in_words).toContain("would not be refunded");
  });

  it("gives no deadline when the host has not set a policy, rather than a made-up one", () => {
    expect(stayCancellation({ cancellationFullRefundDays: null, cancellationHalfRefundDays: 3 }, "2027-01-31", "2027-01-01")).toBeNull();
  });

  it("writes dates with the year, since a stay can be a year out", () => {
    expect(dayWithYear("2027-01-24")).toBe("Sun, Jan 24, 2027");
  });
});

describe("the price of a stay", () => {
  it("is the public range, per night and for the whole stay", () => {
    expect(stayPrice(55, 3)).toMatchObject({
      currency: "USD",
      per_night: { min: 55, max: 65 },
      whole_stay: { min: 165, max: 195, nights: 3 },
    });
  });

  it("is not given for a room with no rate", () => {
    expect(stayPrice(0, 2)).toBeNull();
  });
});
