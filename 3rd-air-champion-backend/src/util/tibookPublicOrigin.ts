import { TIBOOK_ORIGIN, cleanOrigin } from "../shared/generated/util/tibookSite";

/**
 * The address TiBook is published at, for links the backend writes into the
 * room pages and the public API's description. TIBOOK_ORIGIN in the shared
 * util/tibookSite is the one place it is set; TIBOOK_PUBLIC_ORIGIN in the
 * backend's .env only overrides it, to try a domain before committing it.
 */
export const tibookPublicOrigin = () => cleanOrigin(process.env.TIBOOK_PUBLIC_ORIGIN || TIBOOK_ORIGIN);
