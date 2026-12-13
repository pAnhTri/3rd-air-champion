// How the TiBook connector (route/assistantRoute) reads the words a guest used
// for a room, when an AI assistant passes them on instead of a room name.
//
// Why this exists: Anh-Tuan, acting as a guest, asked Meta's Muse to "book the
// private room" (2026-12). The connector wanted an exact name, so Muse went
// round again — list the rooms, guess, refuse, ask the guest — and it only got
// there once he said "private bathroom". Assistants pass on what the guest
// said: "king room", "the one with its own bath", "cheapest", "ensuite". Each
// round trip is seconds of the guest waiting and another chance to guess wrong,
// so the connector reads those words itself.
//
// What keeps this safe: it only ever NARROWS the rooms. A room is booked from
// these words only when exactly one room is left after the words, the party
// size and the nights — and even then the read-back names the room and the
// guest confirms before anything is sent. When the words leave several, the
// assistant is given them to ask the guest about; it is never chosen for them
// (TT's rule too: rooms differ, and picking for a guest who did not say is
// choosing something they live with for the stay).
//
// English only. Assistants translate a guest's words into English tool calls;
// the six languages TiBook itself speaks are TT's job (src/util/askTT.ts).

export interface RoomForWords {
  name: string;
  maxGuests: number | null;
  bathroom: "private" | "shared" | null;
  /** The room's facts as words, to look a feature up in: privacy, bathroom, beds, highlights. */
  facts: string;
  /** The room's nightly base rate, only to order "cheapest" — never shown. */
  price: number;
}

export type Preference = "cheapest" | "biggest";

export interface RoomWords<R> {
  /** The rooms the words leave, before party size and nights. */
  rooms: R[];
  /** Order to pick in, when the guest asked for the cheapest or the biggest. */
  prefer: Preference | null;
  /** What was understood, in words the assistant can repeat to the guest. */
  understood: string[];
  /** Whether any word was understood at all; false means "not a room I know". */
  read: boolean;
}

const BATH = String.raw`(?:bath(?:room)?s?|restroom|toilet|wc|shower)`;

// Each phrase and what it means. Tested against the guest's words lowercased,
// with punctuation turned into spaces.
const OWN_BATH = new RegExp(
  String.raw`\b(?:private|own|attached|personal|separate|dedicated|in[ -]?room|inside)\s+(?:\w+\s+)?${BATH}|\ben[ -]?suite\b|\b${BATH}\s+(?:of\s+(?:my|its|their)\s+own|attached|inside|in\s+the\s+room)\b|\b(?:no|not)\s+shar(?:ed|ing)\s+(?:(?:a|the)\s+)?${BATH}|\b${BATH}\s+(?:is\s+)?not\s+shared\b`,
);
// "not shared" with no bathroom word counts only when it is all the guest
// said. Anywhere else it was read as the bathroom even in "a private room, not
// shared with anyone", which is about the room, and Chill and Cozy were
// dropped from a guest who never mentioned a bathroom.
const BARE_NOT_SHARED = /^(?:not\s+shared|no\s+shar(?:ed|ing))$/;
const SHARED_BATH = new RegExp(String.raw`\bshar(?:ed|e|ing)\s+(?:a\s+|the\s+)?${BATH}|\b${BATH}\s+(?:is\s+)?shared\b|\bcommon\s+${BATH}|\bhall(?:way)?\s+${BATH}`);
const CHEAPEST = /\b(?:cheap(?:est|er)?|budget|lowest\s+(?:price|rate|cost)|least\s+expensive|most\s+affordable|affordable|inexpensive|economy|basic)\b/;
// "big TV" is the television, not the room: those words are left to FEATURES.
const BIGGEST = /\b(?:big(?:gest|ger)?|large(?:st|r)?|huge)\b(?!\s+(?:tv|television|screen))|\b(?:most\s+space|spacious|roomiest|family)\b/;

// A feature a guest might ask for by name, and the words in the facts that
// show a room has it. Only what roomFactsData says, so nothing is promised
// that a room does not have — "king bed" finds no room, because none has one,
// and the assistant is told that rather than handed the room called King.
const FEATURES: { asked: RegExp; label: string; has: RegExp }[] = [
  { asked: /\bbalcon(?:y|ies)\b|\bterrace\b|\bpatio\b/, label: "a balcony", has: /balcony/i },
  { asked: /\b(?:bath)?tub\b|\bsoak\b/, label: "a bathtub", has: /bathtub/i },
  { asked: /\bback\s?yard\b|\bgarden\b|\boutdoor\b/, label: "a backyard", has: /backyard/i },
  { asked: /\bsofa(?:\s?bed)?\b|\bcouch\b|\bpull[ -]?out\b|\bextra\s+bed\b/, label: "a sofa bed", has: /sofa bed/i },
  { asked: /\bcoffee\b/, label: "a coffee maker", has: /coffee/i },
  { asked: /\bmicrowave\b/, label: "a microwave", has: /microwave/i },
  { asked: /\b(?:mini[ -]?)?fridge\b|\brefrigerator\b/, label: "a mini fridge", has: /fridge/i },
  // "mini split" is the unit in King, Queen and Cute; Chill and Cozy are on
  // central air (roomFactsData, 2026-12-06), which is air conditioning too.
  { asked: /\bmini[ -]?split\b/, label: "a mini split", has: /^(?!.*central air).*air conditioning/i },
  { asked: /\b(?:ac|a\/c|air\s?con(?:ditioning)?|aircon)\b/, label: "air conditioning", has: /air conditioning/i },
  { asked: /\b(?:big|large|huge|65(?:[ -]?inch)?)\s+(?:tv|television|screen)\b/, label: "the 65-inch TV", has: /65-inch/i },
  { asked: /\b(?:double|full)(?:[ -]size)?\s+bed\b/, label: "a double bed", has: /double bed/i },
  { asked: /\bqueen(?:[ -]size[d]?)?\s+bed\b/, label: "a queen bed", has: /queen bed/i },
  { asked: /\bking(?:[ -]size[d]?)?\s+bed\b/, label: "a king bed", has: /king bed/i },
];

// Words that say nothing about WHICH room: "a private room" is every room here
// (roomFactsData roomTypeOf). Recognised so the reply says so, rather than
// treating the guest's words as not understood.
const ANY_ROOM = /\b(?:private|lock(?:able|ed)?|own\s+room|quiet|any|whichever|available|free|open|room)\b/;

// Rooms whose names are also everyday words a guest describes a room with:
// "something cozy and quiet", "a cute room with a private bath". Read as the
// room's NAME only when the guest plainly means the name: written with a
// capital ("Cozy"), "the cozy room", "room cozy" ("Room: Cozy"), or the name
// alone. Otherwise "cozy and quiet" picked Cozy (a shared bathroom) as the only
// room, and "a cute room with a private bath" was refused although Cute has one.
const WORD_NAMES = /^(?:cute|chill|cozy|cosy)$/;
const meansTheName = (said: string, q: string, name: string) =>
  new RegExp(String.raw`\b${escape(name.charAt(0).toUpperCase() + name.slice(1))}\b`).test(said) ||
  new RegExp(String.raw`^(?:the\s+)?${escape(name)}(?:\s+room)?$|\bthe\s+${escape(name)}\s+room\b|\broom\s+${escape(name)}\b`).test(q);

const clean = (s: string) =>
  s.toLowerCase().replace(/[’']s\b/g, "").replace(/[^a-z0-9/ -]+/g, " ").replace(/\s+/g, " ").trim();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\/-]/g, "\$&");

/**
 * The rooms a guest's words point to. A room NAME counts first: "the King
 * room", "king's", "Room: Queen". "king bed" is a bed, not the room King (King
 * has a queen bed). Several names ("King or Queen") leave both.
 *
 * The rest of the words still count after a name. "Chill with a private bath"
 * is a contradiction (Chill shares one), and booking Chill on the name alone
 * would put the guest where they said they did not want to be. It comes back
 * with no rooms, and the assistant is told what did not fit.
 */
export const readRoomWords = <R extends RoomForWords>(rooms: R[], said: unknown): RoomWords<R> => {
  const none: RoomWords<R> = { rooms: [], prefer: null, understood: [], read: false };
  if (typeof said !== "string") return none;
  let q = clean(said);
  if (!q) return none;

  // Longest name first, so a "ChillChill" would not be read as "Chill".
  const named: R[] = [];
  for (const r of [...rooms].sort((a, b) => b.name.length - a.name.length)) {
    const name = clean(r.name);
    const re = new RegExp(String.raw`\b${escape(name)}\b(?![ -]?(?:size|sized|bed))`, "g");
    if (WORD_NAMES.test(name) && !meansTheName(said, q, name)) continue;
    if (re.test(q)) {
      named.push(r);
      q = q.replace(re, " ");
    }
  }

  let left = named.length > 0 ? rooms.filter((r) => named.includes(r)) : rooms;
  const understood: string[] =
    named.length === 0 ? [] : [named.length === 1 ? `the room ${named[0].name}` : `one of ${named.map((r) => r.name).join(", ")}`];
  const keep = (label: string, pick: (r: R) => boolean) => {
    left = left.filter(pick);
    understood.push(label);
  };
  if (OWN_BATH.test(q) || BARE_NOT_SHARED.test(q)) keep("its own bathroom", (r) => r.bathroom === "private");
  else if (SHARED_BATH.test(q)) keep("a shared bathroom", (r) => r.bathroom === "shared");
  for (const f of FEATURES) if (f.asked.test(q)) keep(f.label, (r) => f.has.test(r.facts));
  const prefer: Preference | null = CHEAPEST.test(q) ? "cheapest" : BIGGEST.test(q) ? "biggest" : null;
  if (prefer) understood.push(prefer === "cheapest" ? "the lowest price" : "the most space");

  if (understood.length > 0) return { rooms: left, prefer, understood, read: true };
  // "private room", "any room", "whatever is free": every room is one.
  return ANY_ROOM.test(q) ? { rooms, prefer: null, understood: ["any room (every room is a private room)"], read: true } : none;
};

/** The cheapest or the biggest of the rooms left; ties stay, for the guest to choose. */
export const applyPreference = <R extends RoomForWords>(rooms: R[], prefer: Preference | null): R[] => {
  if (!prefer || rooms.length <= 1) return rooms;
  const score = (r: R) => (prefer === "cheapest" ? -r.price : r.maxGuests ?? 0);
  const best = Math.max(...rooms.map(score));
  return rooms.filter((r) => score(r) === best);
};
