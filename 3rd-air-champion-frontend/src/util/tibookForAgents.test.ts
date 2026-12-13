import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  bookHtml,
  cleanOrigin,
  connectorUrl,
  isPlaceholderOrigin,
  llmsTxt,
  PLACEHOLDER_ORIGIN,
  TIBOOK_ORIGIN,
  robotsTxt,
  sitemapXml,
} from "./tibookForAgents";
import { STRUCTURED_DATA_ID, tibookStructuredData } from "./tibookStructuredData";

// What an AI assistant reads about TiBook without running it. Written after
// Muse said TiBook had "no special access for external AI agents through API,
// MCP or llms.txt" (2026-12-13), while the connector was live and unmentioned.
// The promises: it names the connector everywhere an assistant looks, /book is
// TiBook from the first byte, and it says nothing a room card would not.

const O = "https://tibook.test";
const INDEX = readFileSync(resolve(__dirname, "../../index.html"), "utf8");

describe("the address", () => {
  it("is TiBook's real address unless the build sets another, and a placeholder is caught", () => {
    expect(cleanOrigin(undefined)).toBe(TIBOOK_ORIGIN);
    expect(isPlaceholderOrigin(TIBOOK_ORIGIN)).toBe(false);
    expect(isPlaceholderOrigin(PLACEHOLDER_ORIGIN)).toBe(true);
    expect(isPlaceholderOrigin("https://ttbook.com")).toBe(false);
  });

  it("puts the connector under the site's own /api, without a doubled slash", () => {
    expect(connectorUrl("https://tibook.test/")).toBe("https://tibook.test/api/assistant/mcp");
  });
});

describe("/llms.txt", () => {
  const txt = llmsTxt(O);

  it("leads with the house and names the connector and its tools", () => {
    expect(txt.startsWith("# TT House — TiBook\n")).toBe(true);
    expect(txt).toContain("https://tibook.test/api/assistant/mcp");
    expect(txt).toContain("prepare_booking_request");
    expect(txt).toContain(`https://tibook.test/book`);
  });

  it("carries the rules that have cost the house before: the check-out morning and the 1am arrival", () => {
    expect(txt).toContain("The check-out day is the morning the guest leaves; it is not a night.");
    expect(txt).toContain("1am on Tuesday is booked from Monday night");
    expect(txt).toContain("A request is not a booking");
  });

  it("names the motto as a promise to guests", () => {
    expect(txt).toContain('Its promise to guests: "Your comfort. Our mission."');
  });

  it("says every room is private and which share a bathroom — the question Muse could not answer", () => {
    expect(txt).toContain("Every room is a private room with a lock on the door");
    expect(txt).toMatch(/- King: up to 3 guests; 1 queen bed, 1 sofa bed; own bathroom/);
    expect(txt).toMatch(/- Chill: up to 2 guests; 1 queen bed; shared bathroom/);
    expect(txt).not.toContain(" ");
  });

  it("gives no door code, street address or price figure", () => {
    expect(txt).not.toMatch(/\d{4}#|\$\d/);
    expect(txt).toContain("street address is sent once the host confirms");
  });
});

describe("/robots.txt and /sitemap.xml", () => {
  it("lets TiBook and llms.txt be read, keeps TiWork out, and points to the sitemap", () => {
    const robots = robotsTxt(O);
    expect(robots).toContain("Allow: /book\n");
    expect(robots).toContain("Disallow: /work\n");
    expect(robots).toContain("Sitemap: https://tibook.test/sitemap.xml");
    expect(sitemapXml(O)).toContain("<loc>https://tibook.test/book</loc>");
  });
});

describe("the /book page", () => {
  const html = bookHtml(INDEX, O, STRUCTURED_DATA_ID);

  it("is TiBook from the first byte, not TiMag's shell", () => {
    expect(html).toContain("<title>TiBook — book a room at TT House, Silicon Valley</title>");
    expect(html).not.toContain("<title>TiMag</title>");
    expect(html).toContain('<meta name="description"');
    expect(html).toContain('<link rel="canonical" href="https://tibook.test/book" />');
    expect(html).toContain('href="/llms.txt"');
  });

  it("keeps the app: the same root and the same script", () => {
    expect(html).toContain('<div id="root"></div>');
    expect(html).toContain('<script type="module" src="/src/main.tsx"></script>');
  });

  it("describes the house in schema.org terms under the id TiBook replaces once it loads", () => {
    const m = html.match(new RegExp(`<script type="application/ld\\+json" id="${STRUCTURED_DATA_ID}">(.*?)</script>`));
    expect(m).not.toBeNull();
    const data = JSON.parse(m![1]);
    expect(data.name).toBe("TT House");
    expect(data.containsPlace).toHaveLength(5);
    expect(JSON.stringify(data.potentialAction)).toContain("https://tibook.test/api/assistant/mcp");
  });

  it("tells a reader without JavaScript about the connector and the rooms", () => {
    const noscript = html.slice(html.indexOf("<noscript>"), html.indexOf("</noscript>"));
    expect(noscript).toContain("api/assistant/mcp");
    expect(noscript).toContain("Cozy: up to 1");
  });

  it("breaks the build rather than ship /book as TiMag if index.html changes shape", () => {
    expect(() => bookHtml("<html></html>", O, STRUCTURED_DATA_ID)).toThrow(/not found in index.html/);
  });
});

describe("TiBook's live structured data", () => {
  it("offers the connector beside TiBook as a way to ask to book", () => {
    const data = tibookStructuredData(null, [], "https://tibook.test/book");
    const targets = (data.potentialAction as any).target.map((t: any) => t.urlTemplate);
    expect(targets).toEqual(["https://tibook.test/book", "https://tibook.test/api/assistant/mcp"]);
  });
});
