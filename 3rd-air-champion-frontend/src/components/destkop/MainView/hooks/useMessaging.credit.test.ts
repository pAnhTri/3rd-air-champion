import { describe, expect, it, vi } from "vitest";

// The hook keeps two bits of UI state; the confirmation text needs neither.
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), useState: (v: unknown) => [v, () => {}] }));

import { useMessaging } from "./useMessaging";

// A guest with $20 credit asked to book and was quoted the full price (host,
// 2026-12-16). Credit marked used on the booking comes off "To pay" on a line
// of its own — never as a fee on the stay.

const build = () =>
  useMessaging({
    monthMap: new Map(),
    currentMonth: new Date(2026, 11, 1),
    currentGuest: null,
    paidDates: [],
    airbnbName: "",
    airbnbAddress: "",
    senderName: "Anh-Tuan",
  }).buildConfirmationForBookings;

const stay = { startDate: "2026-12-20", duration: 2, roomName: "Chill", pricePerNight: 85 };

describe("the booking confirmation with guest credit", () => {
  it("takes the credit off what is to pay, on its own line", () => {
    const text = build()("Alaa", [stay], 0, 20);
    expect(text).toContain("Total price = $170");
    expect(text).toContain("Your credit = -$20");
    expect(text).toContain("To pay = $150");
  });

  it("says nothing about credit when none was used", () => {
    const text = build()("Alaa", [stay]);
    expect(text).not.toContain("credit");
    expect(text).toContain("To pay = $170");
  });

  it("counts credit and a prepaid amount together", () => {
    const text = build()("Alaa", [stay], 50, 20);
    expect(text).toContain("Your credit = -$20");
    expect(text).toContain("Total paid = $50");
    expect(text).toContain("To pay = $100");
  });
});
