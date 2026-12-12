// ONE shared AuthClient for the whole app (React components AND the axios interceptors use it).
import { AuthClient } from "../api/AuthClient.js";
import { AUTH_URL } from "../api/config.js";

export const auth = new AuthClient({ baseUrl: AUTH_URL });
