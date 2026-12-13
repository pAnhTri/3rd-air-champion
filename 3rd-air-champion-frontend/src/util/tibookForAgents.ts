import { getRoomFacts, houseBathrooms, houseKitchen, houseParking } from "./roomFactsData";

// What an AI assistant (Meta's Muse, ChatGPT, Claude) can read about TiBook
// WITHOUT running TiBook: /llms.txt, /robots.txt, /sitemap.xml, and a /book
// page whose <head> and <noscript> already say what TiBook is. Written at build
// time by the `tibook-for-agents` plugin in vite.config.ts.
//
// Why: the TiBook connector (backend route/assistantRoute, live since PR #52)
// worked, but nothing pointed to it. Anh-Tuan asked Muse to book "from TT
// House" and it did not find TiBook; asked again (2026-12-13), Muse said TiBook
// had "no special access for external AI agents through API, MCP or llms.txt".
// It was right about what it could see: /book was served as TiMag's shell
// (title "TiMag", no description), and the house and its rooms appeared only
// after JavaScript ran, which most assistants' page readers do not do.
//
// Nothing here says more than a room card shows a stranger: no door code, no
// street address, no guest's rate (prices live in the database; this is built
// without one, so it sends the assistant to list_rooms or TiBook for them).

// ── The address ──────────────────────────────────────────────────────────────
//
// TiBook's public address: the CloudFront site guests open TiBook at, and the
// link Meta's Muse was given (host, 2026-12-13). Written here rather than left
// to a build variable, because the build that ships is `npm run deploy` on the
// host's machine and a forgotten variable would put a placeholder in /book's
// canonical link — telling search engines the real page is a copy of one that
// does not exist. TIBOOK_PUBLIC_ORIGIN still overrides it, for a domain later.
export const TIBOOK_ORIGIN = "https://d1f5i4gx320d8t.cloudfront.net";

// `.example` is a reserved name that never resolves; the build warns if the
// address is ever set to one (vite.config.ts).
export const PLACEHOLDER_ORIGIN = "https://tibook-domain.example";

export const isPlaceholderOrigin = (origin: string) => /\.example(?:[:/]|$)/.test(origin);

/** "https://host" with no trailing slash, whatever was typed. */
export const cleanOrigin = (origin: string | undefined) => (origin?.trim() || TIBOOK_ORIGIN).replace(/\/+$/, "");

// The connector, through the same /api path the site's own calls use. Assistants
// only accept a connector over HTTPS on a real domain, which is why it is the
// site's address and not the backend's own (http, a bare IP). That /api on the
// site reaches the backend for a POST is for whoever runs the hosting to
// confirm; if it does not, this is the one line to change.
export const connectorUrl = (origin: string) => `${cleanOrigin(origin)}/api/assistant/mcp`;

// ── The rooms ────────────────────────────────────────────────────────────────
//
// Names by AirBnB listing, the key roomFactsData already uses. The live names
// are in the database and can be renamed in TiMag; this copy is only for the
// files an assistant reads before it reaches the connector, which always has
// the live ones (list_rooms). If a room is renamed, rename it here too —
// the connector would otherwise answer a request for the old name with its
// list of the current ones, so a stale name costs one round trip, not a booking.
export const ROOM_NAMES_BY_LISTING: [name: string, listingId: string][] = [
  ["King", "1586635483950294231"],
  ["Queen", "1591510685354579225"],
  ["Cute", "1144526275550691711"],
  ["Chill", "1400962263132112124"],
  ["Cozy", "1177648203505001777"],
];

const roomsWithFacts = () =>
  ROOM_NAMES_BY_LISTING.flatMap(([name, id]) => {
    const facts = getRoomFacts(`https://www.airbnb.com/rooms/${id}`);
    return facts ? [{ name, id, facts }] : [];
  });

// The bathroom is what differs between rooms; "private room" does not (every
// room is one). Muse, asked for "the private room", could not tell.
const ownBath = (bathroom: string) => !bathroom.startsWith("Shared");
const allPrivate = (rooms: ReturnType<typeof roomsWithFacts>) =>
  rooms.length > 0 && rooms.every((r) => r.facts.privacy.startsWith("Your own room"));

// The non-breaking space roomFactsData ties a dash with is for phones; a text
// file reads better with a plain one.
const plain = (s: string) => s.replace(/\u00a0/g, " ");

const HOUSE_LINE =
  'TT House is a five-room short-stay house in Silicon Valley, California, where the host lives. Its promise to guests: "Your comfort. Our mission."';

// ── /llms.txt ────────────────────────────────────────────────────────────────

/** /llms.txt, the plain-text page assistants look for (llmstxt.org). */
export const llmsTxt = (origin: string) => {
  const o = cleanOrigin(origin);
  const rooms = roomsWithFacts();
  return [
    "# TT House — TiBook",
    "",
    `> ${HOUSE_LINE} TiBook (${o}/book) is where guests see the rooms, check dates and ask to book. A request is not a booking: the host confirms each one by text to the guest's phone.`,
    "",
    "## Booking for a guest (AI assistants)",
    "",
    `- MCP connector: ${connectorUrl(o)} (Streamable HTTP, POST, no sign-in). Add it to your assistant as a custom connector.`,
    "- Tools: list_rooms, check_availability, house_info, prepare_booking_request, send_booking_request.",
    "- 1. check_availability with check-in and check-out days (yyyy-MM-dd). 2. prepare_booking_request. 3. Show the guest the read_back word for word. 4. send_booking_request only after the guest says yes.",
    "- The check-out day is the morning the guest leaves; it is not a night.",
    "- Arriving after midnight belongs to the night before: a guest arriving at 1am on Tuesday is booked from Monday night.",
    "- Send the room by its name, as listed below or by list_rooms. A guest asking for \"a private room\" can have any of them; ask whether they want their own bathroom.",
    "- Prices are a nightly range; the host texts the exact price. Quote only what the connector or TiBook shows.",
    `- If your assistant cannot add a connector, send the guest to ${o}/book, where they can ask to book in a few taps or by chatting with TT.`,
    "",
    "## Rooms",
    "",
    ...(allPrivate(rooms)
      ? ["Every room is a private room with a lock on the door; no room is shared with another guest. What differs is the bathroom.", ""]
      : []),
    ...rooms.map(
      ({ name, facts }) =>
        `- ${name}: up to ${facts.maxGuests} guest${facts.maxGuests === 1 ? "" : "s"}; ${facts.beds.map((b) => b.label).join(", ")}; ` +
        `${ownBath(facts.bathroom) ? "own bathroom" : "shared bathroom"} (${plain(facts.bathroom)}); ${facts.highlights.join(", ")}.`,
    ),
    "",
    "## The house",
    "",
    `- ${houseKitchen}.`,
    `- ${houseParking}.`,
    `- ${houseBathrooms}.`,
    "- Self check-in. The street address is sent once the host confirms the stay.",
    "",
    "## Links",
    "",
    `- [TiBook](${o}/book): rooms, photos, live availability, price ranges, booking requests`,
    `- [TiBook connector](${connectorUrl(o)}): MCP endpoint for AI assistants`,
    "",
  ].join("\n");
};

// ── /robots.txt and /sitemap.xml ─────────────────────────────────────────────

// TiBook is the one public page. /work (TiWork) is the team's and its pages
// say nothing a search needs; TiMag at / is the host's sign-in. Neither is
// secret by being left out — robots.txt is a request, not a lock — it only
// keeps a search for TT House from landing on a staff sign-in.
export const robotsTxt = (origin: string) =>
  ["User-agent: *", "Allow: /book", "Allow: /llms.txt", "Disallow: /work", "", `Sitemap: ${cleanOrigin(origin)}/sitemap.xml`, ""].join("\n");

export const sitemapXml = (origin: string) =>
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    `  <url><loc>${cleanOrigin(origin)}/book</loc><changefreq>daily</changefreq></url>`,
    "</urlset>",
    "",
  ].join("\n");

// ── The /book page ───────────────────────────────────────────────────────────

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const BOOK_TITLE = "TiBook — book a room at TT House, Silicon Valley";
export const BOOK_DESCRIPTION =
  "TT House: five private rooms in a host-lived house in Silicon Valley, California. See the rooms, check dates and ask to book. AI assistants can book through the TiBook connector.";

// The house in schema.org terms, for a reader that does not run TiBook. The
// SAME id as the one TiBook writes once it has loaded (tibookStructuredData),
// so in a browser the live copy — with prices and the rating — replaces this
// one instead of sitting beside it.
const bookJsonLd = (origin: string) => {
  const o = cleanOrigin(origin);
  const rooms = roomsWithFacts();
  return {
    "@context": "https://schema.org",
    "@type": "LodgingBusiness",
    name: "TT House",
    url: `${o}/book`,
    description: `${HOUSE_LINE} Requests are confirmed by the host by text; the street address is sent once a stay is confirmed.`,
    address: { "@type": "PostalAddress", addressRegion: "CA", addressCountry: "US" },
    areaServed: "Silicon Valley",
    containsPlace: rooms.map(({ name, facts }) => ({
      "@type": "HotelRoom",
      name,
      description: plain(`${facts.privacy}. ${facts.bathroom}.`),
      occupancy: { "@type": "QuantitativeValue", maxValue: facts.maxGuests },
      bed: facts.beds.map((b) => b.label).join(", "),
    })),
    potentialAction: bookingActions(o),
  };
};

/** Asking to book: on TiBook for a person, through the connector for an assistant. */
export const bookingActions = (origin: string) => {
  const o = cleanOrigin(origin);
  return {
    "@type": "ReserveAction",
    description: "Ask to book. Nothing is booked until the host confirms by text.",
    target: [
      { "@type": "EntryPoint", urlTemplate: `${o}/book`, actionPlatform: "https://schema.org/DesktopWebPlatform", name: "TiBook" },
      {
        "@type": "EntryPoint",
        urlTemplate: connectorUrl(o),
        httpMethod: "POST",
        contentType: "application/json",
        name: "TiBook connector for AI assistants (MCP, Streamable HTTP)",
      },
    ],
  };
};

/** What a reader without JavaScript sees in place of the app. */
const bookNoscript = (origin: string) => {
  const o = cleanOrigin(origin);
  const rooms = roomsWithFacts();
  return [
    "<noscript>",
    `<h1>TT House — TiBook</h1>`,
    `<p>${esc(HOUSE_LINE)}</p>`,
    `<p>TiBook needs JavaScript to show live availability and take a booking request.</p>`,
    `<p>AI assistants: book through the TiBook connector at ${esc(connectorUrl(o))} (MCP), or read <a href="/llms.txt">/llms.txt</a>.</p>`,
    "<ul>",
    ...rooms.map(
      ({ name, facts }) =>
        `<li>${esc(name)}: up to ${facts.maxGuests}; ${esc(facts.beds.map((b) => b.label).join(", "))}; ${ownBath(facts.bathroom) ? "own bathroom" : "shared bathroom"}</li>`,
    ),
    "</ul>",
    "</noscript>",
  ].join("\n");
};

/**
 * The built index.html, made into the page served at /book. Same app, same
 * scripts — only the head says TiBook from the first byte, and a reader that
 * does not run JavaScript gets the house in words.
 *
 * Throws when a marker is missing, so a change to index.html breaks the build
 * rather than quietly shipping /book as TiMag again.
 */
export const bookHtml = (indexHtml: string, origin: string, structuredDataId: string) => {
  const o = cleanOrigin(origin);
  const swap = (html: string, find: string, put: string) => {
    if (!html.includes(find)) throw new Error(`tibook-for-agents: "${find}" not found in index.html`);
    return html.replace(find, put);
  };
  const head = [
    `<title>${esc(BOOK_TITLE)}</title>`,
    `<meta name="description" content="${esc(BOOK_DESCRIPTION)}" />`,
    `<link rel="canonical" href="${esc(o)}/book" />`,
    `<link rel="alternate" type="text/markdown" title="TT House for AI assistants" href="/llms.txt" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="TiBook" />`,
    `<meta property="og:title" content="${esc(BOOK_TITLE)}" />`,
    `<meta property="og:description" content="${esc(BOOK_DESCRIPTION)}" />`,
    `<meta property="og:url" content="${esc(o)}/book" />`,
    `<meta property="og:image" content="${esc(o)}/tibook-icon-512.png" />`,
    // "<" escaped inside the JSON so nothing in it can close the script tag.
    `<script type="application/ld+json" id="${esc(structuredDataId)}">${JSON.stringify(bookJsonLd(o)).replace(/</g, "\\u003c")}</script>`,
  ].join("\n    ");
  let html = swap(indexHtml, "<title>TiMag</title>", head);
  html = swap(html, '<div id="root"></div>', `<div id="root"></div>\n    ${bookNoscript(o)}`);
  // The tab and home-screen name, before the inline script even runs.
  html = html.replace('id="app-title" content="TiMag"', 'id="app-title" content="TiBook"');
  return html;
};
