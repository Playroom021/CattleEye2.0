import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AuthClient } from '../api/AuthClient.js';
import { AUTH_URL } from '../api/config.js';

const Ctx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const clientRef = useRef(null);
  if (!clientRef.current) clientRef.current = new AuthClient({ baseUrl: AUTH_URL, onAuthChange: setUser });
  const auth = clientRef.current;

  // On every page load: try to restore the session from the refresh cookie.
  useEffect(() => {
    auth.init().finally(() => setLoading(false));
  }, [auth]);

  // Re-read the user from the server (e.g. after enabling 2FA)
  const refreshUser = useCallback(async () => {
    const data = await auth.me();
    setUser(data.user);
  }, [auth]);

  return <Ctx.Provider value={{ user, loading, auth, refreshUser }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
