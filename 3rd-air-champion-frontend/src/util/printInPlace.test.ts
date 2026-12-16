import { describe, expect, it, vi } from "vitest";
import { printInPlace, PRINT_FRAME_CSS, PRINT_ROOT_ID } from "./printInPlace";

// The bills used to print from window.open(""), which on the host's phone
// threw them out of the installed TiMag app and printed nothing. These pin the
// in-place way: the sheet goes into THIS page, print opens here, and the page
// is put back as it was once printing is done.

const fakePage = () => {
  const children: any[] = [];
  const doc: any = {
    title: "TiMag",
    body: { appendChild: (el: any) => children.push(el) },
    createElement: () => {
      const el: any = { id: "", innerHTML: "" };
      el.remove = () => children.splice(children.indexOf(el), 1);
      return el;
    },
    getElementById: (id: string) => children.find((c) => c.id === id) ?? null,
  };
  const listeners: Record<string, () => void> = {};
  const win: any = {
    print: vi.fn(() => expect(doc.title).toBe("Alaa — 2026 statement")),
    addEventListener: (name: string, fn: () => void) => (listeners[name] = fn),
    removeEventListener: (name: string) => delete listeners[name],
  };
  return { doc, win, children, listeners };
};

const sheet = { title: "Alaa — 2026 statement", css: `#${PRINT_ROOT_ID} h1{}`, bodyHtml: "<h1>Total $803</h1>" };

describe("printing a bill in place", () => {
  it("puts the sheet in this page and opens print — no new window", () => {
    const { doc, win, children } = fakePage();
    printInPlace(sheet, doc, win);
    expect(win.print).toHaveBeenCalledTimes(1);
    expect(children).toHaveLength(1);
    expect(children[0].id).toBe(PRINT_ROOT_ID);
    expect(children[0].innerHTML).toContain("<h1>Total $803</h1>");
    expect(children[0].innerHTML).toContain(PRINT_FRAME_CSS);
  });

  it("gives the app back once printing is done", () => {
    const { doc, win, children, listeners } = fakePage();
    printInPlace(sheet, doc, win);
    listeners.afterprint();
    expect(children).toHaveLength(0);
    expect(doc.title).toBe("TiMag");
    expect(listeners.afterprint).toBeUndefined();
  });

  it("never stacks two sheets when an earlier print was not cleaned up", () => {
    const { doc, win, children } = fakePage();
    printInPlace(sheet, doc, win);
    printInPlace(sheet, doc, win);
    expect(children).toHaveLength(1);
  });

  it("hides the sheet on screen and only the sheet shows on paper", () => {
    expect(PRINT_FRAME_CSS).toMatch(/@media screen \{ #tt-print-sheet \{ display: none/);
    expect(PRINT_FRAME_CSS).toMatch(/body > \*:not\(#tt-print-sheet\) \{ display: none/);
  });
});
