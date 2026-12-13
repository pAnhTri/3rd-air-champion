import { describe, expect, it } from "vitest";
import { alertSupport, urlBase64ToUint8Array } from "./pushOperations";

const android = {
  hasServiceWorker: true,
  hasPushManager: true,
  hasNotification: true,
  permission: "default",
  isIOS: false,
  isStandalone: false,
};

describe("alertSupport", () => {
  it("lets Chrome on Android turn alerts on, installed or in a tab", () => {
    expect(alertSupport(android)).toBe("ok");
    expect(alertSupport({ ...android, isStandalone: true })).toBe("ok");
  });

  // An iPhone tab has no PushManager at all. "Not supported" would be wrong
  // advice: adding TiMag to the Home Screen is the whole fix.
  it("tells an iPhone in a browser tab to add TiMag to the Home Screen", () => {
    expect(alertSupport({ ...android, isIOS: true, hasPushManager: false })).toBe("ios-needs-install");
  });

  it("lets TiMag on an iPhone Home Screen turn alerts on", () => {
    expect(alertSupport({ ...android, isIOS: true, isStandalone: true })).toBe("ok");
  });

  it("says when the browser cannot do it", () => {
    expect(alertSupport({ ...android, hasPushManager: false })).toBe("unsupported");
  });

  // Once Blocked, asking again shows nothing: the browser answers "denied"
  // without a prompt. The host has to be told where to undo it.
  it("knows a Block cannot be undone from a button", () => {
    expect(alertSupport({ ...android, permission: "denied" })).toBe("blocked");
  });
});

describe("urlBase64ToUint8Array", () => {
  it("turns the server's URL-safe key into the bytes the browser wants", () => {
    // "-_" in URL-safe base64 is "+/" in standard: 0xfb 0xff.
    expect([...urlBase64ToUint8Array("-_8")]).toEqual([0xfb, 0xff]);
  });

  it("copes with the padding the server leaves off", () => {
    expect([...urlBase64ToUint8Array("AQID")]).toEqual([1, 2, 3]);
    expect([...urlBase64ToUint8Array("AQ")]).toEqual([1]);
  });

  it("gives a real VAPID key its 65 bytes", () => {
    const key = "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U";
    const bytes = urlBase64ToUint8Array(key);
    expect(bytes.length).toBe(65);
    expect(bytes[0]).toBe(0x04); // uncompressed P-256 point
  });
});
