import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { auth } from "./client.js";

const Ctx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // On every page load: try to restore the session from the refresh cookie.
  useEffect(() => {
    auth.setOnAuthChange(setUser);
    auth.init().finally(() => setLoading(false));
    return () => auth.setOnAuthChange(null);
  }, []);

  // Re-read the user from the server (e.g. after enabling 2FA)
  const refreshUser = useCallback(async () => {
    const data = await auth.me();
    setUser(data.user);
  }, []);

  return <Ctx.Provider value={{ user, loading, auth, refreshUser }}>{children}</Ctx.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(Ctx);
