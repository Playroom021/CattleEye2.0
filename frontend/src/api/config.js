// Where the AUTH service is.
// Leave VITE_API_BASE unset: requests go to "/api/auth/..." on the SAME domain and are forwarded
// by the Vite dev proxy (local) or the Vercel rewrite (production, see vercel.json).
export const API_BASE = (import.meta.env.VITE_API_BASE ?? "").replace(/\/$/, "");
export const AUTH_URL = `${API_BASE}/api/auth`;
