import mongoose from "mongoose";

// A phone or computer that asked to be told about new booking requests even
// while TiMag is closed (util/pushAlert). One row per browser: the endpoint is
// the browser's own address at its push service, so it is unique, and a phone
// that turns alerts on twice updates its row instead of getting two alerts.
//
// Kept per ACCOUNT (host), like the sent-reminder record: Anh-Tuan and Cindy
// both run the house, and a request should reach whichever of them has alerts
// on. `who` is only a label for the list in TiMag.
//
// The keys are not a secret the server must guard — they only let the server
// encrypt a message to that browser — but the endpoint is never sent back to
// any client, so nobody can push to someone else's phone from TiMag.
const pushSubscriptionSchema = new mongoose.Schema(
  {
    host: { type: mongoose.Schema.ObjectId, ref: "Host", required: true, index: true },
    endpoint: { type: String, required: true, unique: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    who: { type: String, default: "" },
  },
  { timestamps: true },
);

export default mongoose.model("PushSubscription", pushSubscriptionSchema);
