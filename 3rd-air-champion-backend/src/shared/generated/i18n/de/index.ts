// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/i18n/de/index.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

/*
 * TiBook's German, keyed by the English sentence it replaces (see
 * TiBookLanguageContext). Split by screen so two people adding lines to
 * different screens do not collide in one file.
 *
 * Informal "du", as Airbnb writes to German guests: TiBook talks like a person
 * at the door, and "Sie" from the same voice would read as a form.
 */
import { shell } from "./shell";
import { booking } from "./booking";
import { calendar } from "./calendar";
import { sheets } from "./sheets";
import { tt } from "./tt";
import { pages } from "./pages";

export const DE: Record<string, string> = {
  ...shell,
  ...booking,
  ...calendar,
  ...sheets,
  ...tt,
  ...pages,
};
