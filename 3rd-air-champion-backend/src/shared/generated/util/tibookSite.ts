// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/tibookSite.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

// TiBook's public address, in ONE place for the frontend build AND the backend.
//
// Everything that tells a search engine or an AI assistant where TiBook lives
// reads it from here: /book's canonical link, llms.txt, robots.txt,
// sitemap.xml, the public room pages (backend route/roomPagesRoute) and the
// public API's own description (backend route/publicApiRoute). The backend gets
// this file through scripts/sync-cleaning-rule.js, as it gets the room facts,
// so the two cannot come to name different addresses.
//
// Why a guest's assistant found Airbnb and not TiBook (Anh-Tuan, 2026-12-17):
// the only address was the CloudFront one, d1f5i4gx320d8t.cloudfront.net. It
// says nothing about the house, and nothing on it could be read as a page
// about a room. Moving to a domain of the house's own is ONE line: set
// TIBOOK_ORIGIN below to "https://<the domain>", then build and deploy both
// apps. The CloudFront address keeps working beside it, and every page names
// the domain as the real one (the canonical link), so search engines merge the
// two rather than counting a copy.
//
// Written here rather than left to a build variable, because the build that
// ships is `npm run deploy` on the host's machine, and a forgotten variable
// would put a placeholder in /book's canonical link, telling search engines
// the real page is a copy of one that does not exist. TIBOOK_PUBLIC_ORIGIN still
// overrides it, for trying a domain before committing it (frontend build,
// backend .env).
export const TIBOOK_ORIGIN = "https://d1f5i4gx320d8t.cloudfront.net";

// `.example` is a reserved name that never resolves; the build warns if the
// address is ever set to one (vite.config.ts).
export const PLACEHOLDER_ORIGIN = "https://tibook-domain.example";

export const isPlaceholderOrigin = (origin: string) => /\.example(?:[:/]|$)/.test(origin);

/** "https://host" with no trailing slash, whatever was typed. */
export const cleanOrigin = (origin: string | undefined) => (origin?.trim() || TIBOOK_ORIGIN).replace(/\/+$/, "");

// The connector, through the same /api path the site's own calls use. Assistants
// only accept a connector over HTTPS on a real domain, which is why it is the
// site's address and not the backend's own (http, a bare IP).
export const connectorUrl = (origin: string) => `${cleanOrigin(origin)}/api/assistant/mcp`;

// The public, read-mostly API for agents that do not speak MCP (backend
// route/publicApiRoute): rooms, availability with prices and the cancellation
// deadline, and the same two-step booking request the connector sends.
export const publicApiUrl = (origin: string) => `${cleanOrigin(origin)}/api/public/v1`;
export const openApiUrl = (origin: string) => `${publicApiUrl(origin)}/openapi.json`;

// The public room pages, served by the backend so the price and the
// cancellation terms on them are the live ones. /rooms is a CloudFront path
// that has to be pointed at the backend, like /api (TIBOOK.md, "A domain of
// its own").
export const roomsUrl = (origin: string) => `${cleanOrigin(origin)}/rooms`;

/**
 * A room's name as it appears in its page's address: "King" → "king",
 * "Chill Chill" → "chill-chill". Lower case, ASCII, dashes, so the address
 * reads the same typed, spoken or pasted.
 */
export const roomSlug = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const roomPageUrl = (origin: string, roomName: string) => `${roomsUrl(origin)}/${roomSlug(roomName)}`;
