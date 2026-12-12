import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

// <ProtectedRoute><History /></ProtectedRoute>          -> any logged-in user
// <ProtectedRoute role="admin"><Admin /></ProtectedRoute> -> admins only
export default function ProtectedRoute({ children, role }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="page-bg flex min-h-screen items-center justify-center">
        <p className="text-gray-500">Loading…</p>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (role && user.role !== role) return <Navigate to="/" replace />;
  return children;
}
