import mongoose from "mongoose";

const bookingRequestSchema = new mongoose.Schema(
  {
    host: { type: mongoose.Schema.ObjectId, ref: "Host", required: true },
    guestName: { type: String, required: true },
    guestPhone: { type: String, required: true },
    date: { type: Date, required: true },
    room: { type: mongoose.Schema.ObjectId, ref: "Room", required: true },
    duration: { type: Number, required: true },
    numberOfGuests: { type: Number, required: true },
    status: { type: String, required: true, enum: ["pending", "confirmed", "cancelled", "expired", "reserved"] },
    notes: { type: String, default: "" },
    // Which door the request came in by: "" for TiBook (its form and TT), or
    // "assistant" for an AI assistant booking through the TiBook connector
    // (route/assistantRoute). Set by the server, so the host can trust it when
    // counting how many guests now book through assistants.
    source: { type: String, default: "" },
    // When the host's own phone was handed this request to text the host about
    // it (route/reminderPhoneRoute, /request-alert). Claimed as it is handed
    // out, so two runs of the phone's macro never text the same request twice.
    hostTextedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// The host's phone asks for new requests every 30 seconds
// (route/reminderPhoneRoute, /request-alert); this keeps each ask a short read
// of the last couple of hours rather than a scan of every request ever sent.
bookingRequestSchema.index({ host: 1, createdAt: -1 });

export default mongoose.model("BookingRequest", bookingRequestSchema);