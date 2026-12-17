import express, { Request } from "express";
import { requireManager } from "../middleware/requireManager";
import { listYearStatements, loadGuestStatement, statementYear } from "../util/guestStatement";

// TiMag: a guest's year with the house, for the host to read and send on
// (util/guestStatement). Behind the JWT gate AND requireManager: TiBook's own
// session holds a valid token too, and this answers for every guest.
//
// The house comes from the token, never from the request — a hostId in the
// query would let any signed-in account read another house's guests.
const router = express.Router();

router.use(requireManager as any); // same cast server.ts gives authenticateToken

// Who has a statement for the year, with their totals.
router.get("/", async (req: Request, res: any) => {
  const hostId = String((req as any).user.hostId);
  const year = statementYear(req.query.year);
  if (year == null) return res.status(400).json({ error: "Which year?" });
  try {
    res.status(200).json(await listYearStatements(hostId, year));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// One guest's statement.
router.get("/:guestId", async (req: Request, res: any) => {
  const hostId = String((req as any).user.hostId);
  const year = statementYear(req.query.year);
  if (year == null) return res.status(400).json({ error: "Which year?" });
  try {
    const statement = await loadGuestStatement(hostId, String(req.params.guestId), year);
    if (!statement) return res.status(404).json({ error: "Guest not found" });
    res.status(200).json(statement);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
