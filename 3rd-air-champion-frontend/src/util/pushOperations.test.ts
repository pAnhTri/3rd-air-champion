import { describe, expect, it } from "vitest";
import { alertSupport, sameServerKey, serverSaidOn, toggleTopic, topicsFrom, urlBase64ToUint8Array } from "./pushOperations";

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

describe("sameServerKey", () => {
  // A subscription made under old VAPID keys is never reached again; TiMag
  // must notice and subscribe afresh instead of reusing it.
  const key = new Uint8Array([4, 1, 2, 3]);
  it("reuses a subscription made with this key", () => {
    expect(sameServerKey(new Uint8Array([4, 1, 2, 3]).buffer, key)).toBe(true);
  });
  it("replaces one made with another key, or with no key on record", () => {
    expect(sameServerKey(new Uint8Array([4, 9, 2, 3]).buffer, key)).toBe(false);
    expect(sameServerKey(new Uint8Array([4, 1, 2]).buffer, key)).toBe(false);
    expect(sameServerKey(null, key)).toBe(false);
  });
});

describe("serverSaidOn", () => {
  // The host's phone showed "Alerts on" with nothing saved on the server. Only
  // the route's own JSON counts; CloudFront's index.html with a 200 does not.
  it("believes only the route's own answer", () => {
    expect(serverSaidOn({ on: true })).toBe(true);
    expect(serverSaidOn("<!doctype html><html>...</html>")).toBe(false);
    expect(serverSaidOn({ on: false })).toBe(false);
    expect(serverSaidOn({})).toBe(false);
    expect(serverSaidOn(null)).toBe(false);
  });
});

describe("what this phone hears", () => {
  it("reads only the known topics from the server's answer", () => {
    expect(topicsFrom({ on: true, topics: ["hours", "requests", "spam"] })).toEqual(["requests", "hours"]);
    expect(topicsFrom("<!doctype html>")).toEqual([]);
  });

  it("flips one tick and leaves the other", () => {
    expect(toggleTopic(["requests", "hours"], "requests")).toEqual(["hours"]);
    expect(toggleTopic(["hours"], "requests")).toEqual(["requests", "hours"]);
    expect(toggleTopic([], "hours")).toEqual(["hours"]);
  });
});
