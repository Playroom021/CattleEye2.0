// React usage: wrap your app once, then use useAuth() anywhere.
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AuthClient } from './auth-client';

const client = new AuthClient({ baseUrl: import.meta.env.VITE_AUTH_URL }); // e.g. https://api.example.com/api/auth
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    client._onAuthChange = setUser;
    client.init().finally(() => setLoading(false));
  }, []);

  const value = useMemo(() => ({ user, loading, auth: client }), [user, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

export function ProtectedRoute({ children, role }) {
  const { user, loading } = useAuth();
  if (loading) return <p>Loading…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) return <Navigate to="/" replace />;
  return children;
}

// Example login handler:
//   const { auth } = useAuth();
//   const res = await auth.login(email, password, code);
//   if (res.twoFactorRequired) { /* show the code input, then call auth.login again with the code */ }
