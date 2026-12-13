import webpush from "web-push";
import PushSubscription from "../model/pushSubscriptionSchema";
import Room from "../model/roomSchema";
import { AlertRequest, bookingRequestAlert } from "./bookingRequestAlert";

// A notification on the host's phone the moment a guest sends a booking
// request — while TiMag is in the background, or closed.
//
// Web Push: the browser hands TiMag an address at its own push service
// (Google's for Chrome on Android), the server sends an encrypted message
// there, and the phone wakes TiMag's service worker to show it (public/
// push-sw.js). Free, and nothing to sign up for. The server proves it is the
// one TiMag subscribed with by signing with a VAPID key pair, set once in the
// server's environment:
//
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY   (npx web-push generate-vapid-keys)
//   VAPID_SUBJECT                         (mailto: address of the house)
//
// Without them this whole file does nothing and TiMag hides the button, so a
// server deployed before the keys are added carries on exactly as before.

export const vapidPublicKey = () => process.env.VAPID_PUBLIC_KEY ?? "";

export const pushConfigured = () =>
  !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT);

export interface PushTarget {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Resolves on delivery to the push service; rejects with `statusCode` on refusal. */
export type PushSender = (target: PushTarget, payload: string) => Promise<unknown>;

let configuredFor = "";
const webPushSender: PushSender = (target, payload) => {
  const pub = process.env.VAPID_PUBLIC_KEY as string;
  if (configuredFor !== pub) {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT as string, pub, process.env.VAPID_PRIVATE_KEY as string);
    configuredFor = pub;
  }
  return webpush.sendNotification(target, payload, {
    // A request nobody has seen in a day is better found in TiMag than as a
    // stale buzz the next morning.
    TTL: 24 * 60 * 60,
    // "high" lets Android deliver it through Doze instead of at the next
    // maintenance window, which could be many minutes later.
    urgency: "high",
  });
};

let sender: PushSender = webPushSender;
let forceEnabled = false;
/** Tests replace the network; production never calls this. */
export const setPushSender = (fn: PushSender | null) => {
  sender = fn ?? webPushSender;
  forceEnabled = fn !== null;
};

const enabled = () => forceEnabled || pushConfigured();

/**
 * Sends one notification to every browser on the account. A browser whose
 * subscription is gone (uninstalled, permission withdrawn) answers 404 or 410,
 * and is forgotten so it is not tried again on every request. 403 too: the
 * push service says that when the subscription was made with a different
 * VAPID key (keys regenerated on the server), and no retry will ever get
 * through. TiMag re-subscribes with the new key (util/pushOperations).
 */
export const pushToHost = async (hostId: string, payload: object) => {
  if (!enabled()) return { sent: 0, removed: 0 };
  const subs: any[] = await PushSubscription.find({ host: hostId }).lean();
  let sent = 0;
  let removed = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await sender({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload));
        sent += 1;
      } catch (err: any) {
        if (err?.statusCode === 403 || err?.statusCode === 404 || err?.statusCode === 410) {
          await PushSubscription.deleteOne({ _id: s._id });
          removed += 1;
        }
        // Anything else (push service down, a timeout) is left alone: the
        // request is still in TiMag, and the 10-second poll shows it there.
      }
    }),
  );
  return { sent, removed };
};

// ── one alert per guest per Send ────────────────────────────────────────────
//
// TiBook writes one request per stay, all fired together. They are held for a
// few seconds and sent as a single notification per guest, so a guest asking
// for three stays is one buzz that lists the three.

export const BATCH_MS = 4_000;

type Held = AlertRequest & { host: string; guestPhone: string };
const held = new Map<string, { requests: Held[]; timer: ReturnType<typeof setTimeout> }>();

const flush = async (key: string) => {
  const batch = held.get(key);
  held.delete(key);
  if (!batch) return;
  const { host, guestPhone } = batch.requests[0];
  const rooms: any[] = await Room.find({ _id: { $in: batch.requests.map((r) => r.room) } }).select("name").lean();
  const alert = bookingRequestAlert(batch.requests, new Map(rooms.map((r) => [String(r._id), r.name])));
  await pushToHost(host, {
    title: alert.title,
    body: alert.body,
    // The same guest sending again replaces their notification rather than
    // stacking another under it.
    tag: `booking-request-${guestPhone}`,
    url: "/?open=requests",
  });
};

/**
 * Called for every new request, from the one place requests are written
 * (util/createBookingRequest). Never throws and never delays the guest: the
 * request is saved whatever happens to the alert.
 */
export const alertNewBookingRequest = (r: Held) => {
  if (!enabled()) return;
  const key = `${r.host}|${r.guestPhone}`;
  const existing = held.get(key);
  if (existing) {
    existing.requests.push(r);
    return;
  }
  const timer = setTimeout(() => {
    flush(key).catch(() => {});
  }, BATCH_MS);
  // Never the reason a server (or a test run) stays up.
  (timer as any).unref?.();
  held.set(key, { requests: [r], timer });
};

/** Sends whatever is held now. For tests, and harmless anywhere else. */
export const flushBookingRequestAlerts = async () => {
  const keys = [...held.keys()];
  keys.forEach((k) => clearTimeout(held.get(k)!.timer));
  await Promise.all(keys.map(flush));
};
