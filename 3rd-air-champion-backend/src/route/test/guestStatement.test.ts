import express from "express";
import request from "supertest";
import guestStatementRoute from "../guestStatementRoute";
import guestStatementHostRoute from "../guestStatementHostRoute";
import Guest from "../../model/guestSchema";
import Room from "../../model/roomSchema";
import Day from "../../model/daySchema";
import Calendar from "../../model/calendarSchema";
import Charge from "../../model/chargeSchema";
import { createMockHost } from "../../model/test/util/mockHost";

// The yearly statement from both sides: the host reading any guest's year in
// TiMag, and a guest reading their own in TiBook by their phone. What matters
// most, and what to check first if one of these fails:
//  - TiBook's guest session holds a valid token, so the host side must turn it
//    away (requireManager), and must never answer for another house;
//  - a guest's phone gets that guest's statement and nobody else's.

const app = (user: Record<string, any> | null) => {
  const a = express();
  a.use(express.json());
  a.use("/guest-statement", guestStatementRoute);
  a.use((req, _res, next) => {
    if (user) (req as any).user = user;
    next();
  });
  a.use("/guest-statement-host", guestStatementHostRoute);
  return a;
};

let seq = 0;
const house = async () => {
  seq += 1;
  const host: any = await createMockHost(`statement-${seq}-${Date.now()}@example.com`);
  const calendar: any = await new Calendar({ host: host._id }).save();
  const king: any = await Room.create({ host: host._id, name: "King", price: 90, roomCode: "K" });
  const alaa: any = await Guest.create({ name: "Alaa", phone: `408-555-${String(1000 + seq).slice(-4)}`, host: host._id });
  const mai: any = await Guest.create({ name: "Mai", phone: `650-555-${String(2000 + seq).slice(-4)}`, host: host._id });
  const book = async (guest: any, start: string, prices: number[], fees: { label: string; amount: number }[] = []) => {
    for (let i = 0; i < prices.length; i++) {
      const date = new Date(Date.parse(`${start}T00:00:00Z`) + i * 86_400_000);
      await new Day({
        calendar: calendar._id,
        date,
        bookings: [
          { room: king._id, guest: guest._id, price: prices[i], fees, duration: prices.length, startDate: new Date(`${start}T00:00:00Z`) },
        ],
      }).save();
    }
  };
  return { host: String(host._id), alaa, mai, book, asHost: app({ hostId: String(host._id), role: "Host" }) };
};

describe("the host reading a guest's year", () => {
  it("lists the guests with a statement for the year, with their totals", async () => {
    const h = await house();
    await h.book(h.alaa, "2026-03-01", [80, 80], [{ label: "Cleaning", amount: 20 }]);
    await h.book(h.mai, "2025-05-01", [70]);
    const res = await request(h.asHost).get("/guest-statement-host").query({ year: 2026 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual([expect.objectContaining({ guestId: String(h.alaa._id), name: "Alaa", nights: 2, total: 180 })]);
  });

  it("gives one guest's whole statement", async () => {
    const h = await house();
    await h.book(h.alaa, "2026-03-01", [80, 80]);
    await Charge.create({ host: h.host, guest: h.alaa._id, label: "Damage", amount: 30, date: "2026-03-05", paid: false });
    await Guest.updateOne({ _id: h.alaa._id }, { $push: { credits: { amount: 25, note: "Relocation credit", givenOn: "2026-12-05", used: true, usedOn: "2026-12-06" } } });
    const res = await request(h.asHost).get(`/guest-statement-host/${h.alaa._id}`).query({ year: 2026 });
    expect(res.status).toBe(200);
    expect(res.body.guestName).toBe("Alaa");
    expect(res.body.stays[0]).toMatchObject({ room: "King", start: "2026-03-01", checkout: "2026-03-03", total: 160 });
    expect(res.body.totals).toEqual({ stays: 160, charges: 30, credits: 25, total: 165, toPay: 30 });
  });

  it("turns TiBook's own session away", async () => {
    const h = await house();
    const tibook = app({ hostId: h.host, role: "TiBook" });
    expect((await request(tibook).get("/guest-statement-host").query({ year: 2026 })).status).toBe(403);
    expect((await request(tibook).get(`/guest-statement-host/${h.alaa._id}`).query({ year: 2026 })).status).toBe(403);
  });

  it("never answers for another house's guest", async () => {
    const h = await house();
    const other = await house();
    await other.book(other.alaa, "2026-03-01", [80]);
    const res = await request(h.asHost).get(`/guest-statement-host/${other.alaa._id}`).query({ year: 2026 });
    expect(res.status).toBe(404);
    const list = await request(h.asHost).get("/guest-statement-host").query({ year: 2026 });
    expect(list.body).toEqual([]);
  });

  it("asks which year when the year is not one", async () => {
    const h = await house();
    expect((await request(h.asHost).get("/guest-statement-host").query({ year: "soon" })).status).toBe(400);
  });
});

describe("a guest reading their own year in TiBook", () => {
  const guestApp = app(null);

  it("answers their phone with their own statement", async () => {
    const h = await house();
    await h.book(h.alaa, "2026-03-01", [80, 80]);
    await h.book(h.mai, "2026-04-01", [99]);
    const digits = h.alaa.phone.replace(/\D/g, "");
    const res = await request(guestApp).post("/guest-statement/mine").send({ host: h.host, phone: digits, year: 2026 });
    expect(res.status).toBe(200);
    expect(res.body.guestName).toBe("Alaa");
    expect(res.body.totals.total).toBe(160);
    expect(res.body.stays).toHaveLength(1);
  });

  it("sends no ids back", async () => {
    const h = await house();
    await h.book(h.alaa, "2026-03-01", [80]);
    const res = await request(guestApp).post("/guest-statement/mine").send({ host: h.host, phone: h.alaa.phone, year: 2026 });
    expect(JSON.stringify(res.body)).not.toMatch(/[a-f0-9]{24}/);
  });

  it("finds nobody for a number that is not a guest's, or only part of one", async () => {
    const h = await house();
    await h.book(h.alaa, "2026-03-01", [80]);
    expect((await request(guestApp).post("/guest-statement/mine").send({ host: h.host, phone: "212-555-9999", year: 2026 })).body).toBeNull();
    expect((await request(guestApp).post("/guest-statement/mine").send({ host: h.host, phone: "555", year: 2026 })).body).toBeNull();
  });

  it("only looks in the house it was asked about", async () => {
    const h = await house();
    const other = await house();
    await other.book(other.alaa, "2026-03-01", [80]);
    const res = await request(guestApp).post("/guest-statement/mine").send({ host: h.host, phone: other.alaa.phone, year: 2026 });
    expect(res.body).toBeNull();
  });
});
