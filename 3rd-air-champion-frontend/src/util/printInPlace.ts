// Print a sheet (a guest's yearly bill) from THIS page, not from a new one.
//
// The bills first opened window.open("") and printed from there. On a computer
// that works; on the host's phone TiMag is an installed app, and a new window
// throws you out of the app into a blank browser tab — "print or save PDF just
// closes TiMag, and nothing happens" (host, 2026-12-16). So the sheet is put
// into the page itself, everything else is hidden FOR PRINT ONLY, and the
// phone's own print screen opens — its "Save as PDF" is the PDF.
//
// The sheet's CSS must be scoped under `#${PRINT_ROOT_ID}`: it lives in the
// app's page now, and a bare `body{…}` or `td{…}` would restyle the app.

export const PRINT_ROOT_ID = "tt-print-sheet";

// Hidden on screen; on paper, the only thing showing. html/body lose the
// app's fixed height and overflow:hidden (root is 100dvh) or a long bill
// would print as one clipped page.
export const PRINT_FRAME_CSS = `
@media screen { #${PRINT_ROOT_ID} { display: none !important; } }
@media print {
  html, body { height: auto !important; min-height: 0 !important; overflow: visible !important; background: #fff !important; }
  body > *:not(#${PRINT_ROOT_ID}) { display: none !important; }
  #${PRINT_ROOT_ID} { display: block !important; }
}`;

type DocLike = Pick<Document, "createElement" | "getElementById" | "body" | "title">;
type WinLike = Pick<Window, "print" | "addEventListener" | "removeEventListener">;

export const printInPlace = (
  sheet: { title: string; css: string; bodyHtml: string },
  doc: DocLike = document,
  win: WinLike = window,
) => {
  // A sheet left behind by an earlier print (afterprint never fired) goes first.
  doc.getElementById(PRINT_ROOT_ID)?.remove();

  const root = doc.createElement("div");
  root.id = PRINT_ROOT_ID;
  root.innerHTML = `<style>${PRINT_FRAME_CSS}\n${sheet.css}</style>${sheet.bodyHtml}`;
  doc.body.appendChild(root);

  // The PDF is named after the page title — the guest's bill, not "TiMag".
  const appTitle = doc.title;
  doc.title = sheet.title;

  const cleanUp = () => {
    win.removeEventListener("afterprint", cleanUp);
    root.remove();
    doc.title = appTitle;
  };
  win.addEventListener("afterprint", cleanUp);
  win.print();
};
