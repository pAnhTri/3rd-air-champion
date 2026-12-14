import { useEffect, useRef, useState } from "react";
import { FaBell, FaRegBell } from "react-icons/fa";
import {
  ALERT_TOPICS,
  AlertTopic,
  alertsOnHere,
  setAlertTopics,
  toggleTopic,
  browserAlertSupport,
  fetchPushKey,
  sendTestAlert,
  turnAlertsOff,
  turnAlertsOn,
} from "../../util/pushOperations";

// The switch for phone alerts on new booking requests, on the Requests screen
// because that is where a host goes when one has been missed.
//
// It is per BROWSER, not per account: alerts go to this phone (or computer)
// once it says yes, and Cindy turns them on on hers. What it says when it
// cannot turn on is the next step, not just "unavailable".

type State = "loading" | "on" | "off" | "not-set-up" | "ios-needs-install" | "unsupported" | "blocked";

// A label for the server's list of alerting browsers, so a stale one can be
// recognised. Not used for anything else.
const deviceLabel = () => {
  const ua = navigator.userAgent;
  if (/Android/.test(ua)) return "Android phone";
  if (/iPhone|iPad|iPod/.test(ua)) return "iPhone";
  return "Computer";
};

const PhoneAlertsButton = ({ token }: { token: string }) => {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [topics, setTopics] = useState<AlertTopic[]>([]);
  // Every write here goes through this, so a double tap cannot send two.
  const writing = useRef(false);

  useEffect(() => {
    let live = true;
    (async () => {
      const support = browserAlertSupport();
      if (support !== "ok") return live && setState(support);
      try {
        const key = await fetchPushKey(token);
        if (!key.on) return live && setState("not-set-up");
        const heard = await alertsOnHere(token, deviceLabel());
        if (!live) return;
        setState(heard ? "on" : "off");
        setTopics(heard ?? []);
      } catch {
        if (live) setState("off");
      }
    })();
    return () => { live = false; };
  }, [token]);

  const turnOn = async () => {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setNote("");
    try {
      const turned = await turnAlertsOn(token, deviceLabel());
      const result = turned.result;
      if (turned.result === "on") {
        setState("on");
        setTopics(turned.topics);
        // The proof it works, now, rather than at the next guest.
        const { sent } = await sendTestAlert(token).catch(() => ({ sent: 0 }));
        // Said either way: a blank line left the host unable to tell a test
        // on its way from one that never went.
        setNote(
          sent > 0
            ? "A test alert is on its way."
            : "Alerts are on, but the test could not be sent. Try turning them off and on again.",
        );
      } else if (result === "blocked") {
        setState("blocked");
      } else if (result === "not-set-up") {
        setState("not-set-up");
      } else {
        setNote("Tap Allow when the browser asks.");
      }
    } catch {
      setNote("That did not work. Try again in a moment.");
    } finally {
      setBusy(false);
      writing.current = false;
    }
  };

  const turnOff = async () => {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setNote("");
    try {
      await turnAlertsOff(token);
      setState("off");
    } catch {
      setNote("That did not work. Try again in a moment.");
    } finally {
      setBusy(false);
      writing.current = false;
    }
  };

  const flip = async (topic: AlertTopic) => {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setNote("");
    try {
      setTopics(await setAlertTopics(token, toggleTopic(topics, topic)));
    } catch {
      setNote("That did not save. Try again in a moment.");
    } finally {
      setBusy(false);
      writing.current = false;
    }
  };

  if (state === "loading" || state === "not-set-up") return null;

  const hint =
    state === "ios-needs-install"
      ? "To get alerts on an iPhone, add TiMag to the Home Screen and open it from there."
      : state === "unsupported"
        ? "This browser cannot show alerts. Samsung Internet or Chrome on your phone can."
        : state === "blocked"
          ? "Alerts are blocked for TiMag. Allow notifications in the browser's site settings, then come back."
          : note;

  return (
    <div className="ml-auto flex flex-col items-end">
      {(state === "on" || state === "off") && (
        <button
          type="button"
          disabled={busy}
          onClick={state === "on" ? turnOff : turnOn}
          className={`flex items-center gap-1.5 text-xs font-semibold rounded-full px-2.5 py-1 border transition-colors disabled:opacity-50 ${
            state === "on" ? "border-green-300 bg-green-50 text-green-700" : "border-gray-200 text-gray-500 hover:text-gray-700"
          }`}
          title={state === "on" ? "New booking requests alert this phone. Tap to stop." : "Get an alert on this phone when a guest sends a request"}
        >
          {state === "on" ? <FaBell /> : <FaRegBell />}
          {state === "on" ? "Alerts on" : "Alert me"}
        </button>
      )}
      {state === "on" && (
        // What this phone hears. Per phone: Cindy can hear only the cleaners'
        // hours while the host's phone hears only requests.
        <div className="mt-1 flex gap-3 text-[11px] text-gray-600">
          {ALERT_TOPICS.map((a) => (
            <label key={a.topic} className="flex items-center gap-1">
              <input
                type="checkbox"
                disabled={busy}
                checked={topics.includes(a.topic)}
                onChange={() => flip(a.topic)}
              />
              {a.label}
            </label>
          ))}
        </div>
      )}
      {hint && <p className="mt-1 max-w-[16rem] text-right text-[11px] leading-snug text-gray-500">{hint}</p>}
    </div>
  );
};

export default PhoneAlertsButton;
