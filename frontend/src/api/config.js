// Single place that decides where the backend is.
// VITE_API_BASE unset -> relative URLs ("/api/auth/...") -> used with a Vercel proxy rewrite.
export const API_BASE = (import.meta.env.VITE_API_BASE ?? '').replace(/\/$/, '');
export const AUTH_URL = `${API_BASE}/api/auth`;
export const EXAMPLE_URL = `${API_BASE}/api/example`;
