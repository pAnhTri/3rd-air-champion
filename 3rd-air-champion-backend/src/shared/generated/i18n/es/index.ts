// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/i18n/es/index.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

/*
 * TiBook's Spanish, keyed by the English sentence it replaces (see
 * TiBookLanguageContext). Split by screen, as the others are.
 *
 * Neutral Latin American Spanish with "tú", as Airbnb writes to Spanish-
 * speaking guests: the house's Spanish-speaking guests are mostly from Mexico
 * and Central America or grew up in California, and Spain's "vosotros",
 * "móvil" and "ordenador" would read as foreign to them. Never "vos".
 *
 * Words Airbnb's Latin American guests already know: anfitrión, Superanfitrión,
 * huésped, reserva, estadía, lista de deseos, llegada/salida. A held (reserved,
 * unpaid) stay is "apartada" — "reservada" would read as confirmed.
 *
 * Spanish genders every adjective, and TiBook rarely knows the guest's gender
 * or a room name's. So lines are written around it — "Hola de nuevo" rather
 * than "Bienvenido/a", "{room} está libre" rather than "ocupada".
 *
 * Room names, TiBook, TT, "Ask TT" and AirBnB are names and stay as they are.
 */
import { shell } from "./shell";
import { booking } from "./booking";
import { calendar } from "./calendar";
import { sheets } from "./sheets";
import { tt } from "./tt";
import { pages } from "./pages";

export const ES: Record<string, string> = {
  ...shell,
  ...booking,
  ...calendar,
  ...sheets,
  ...tt,
  ...pages,
};
