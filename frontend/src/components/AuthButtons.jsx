import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

// Shown in the NavBar: Login / Sign up for guests, name + Logout for users.
export default function AuthButtons() {
  const { user, loading, auth } = useAuth();
  const navigate = useNavigate();

  if (loading) return null;

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Link to="/login" className="rounded-full px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:text-green-700">
          Login
        </Link>
        <Link to="/register" className="hidden rounded-full bg-green-700 px-4 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:bg-green-800 sm:block">
          Sign up
        </Link>
      </div>
    );
  }

  async function logout() {
    localStorage.removeItem("cattleeye_last_prediction"); // don't leave a user's result behind
    await auth.logout();
    navigate("/login");
  }

  return (
    <div className="flex items-center gap-2">
      <Link to="/account" className="hidden max-w-[8rem] truncate text-sm font-medium text-gray-700 hover:text-green-700 sm:block">
        {user.name?.split(" ")[0] || "Account"}
      </Link>
      <button onClick={logout} className="rounded-full border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:border-green-300 hover:text-green-700">
        Logout
      </button>
    </div>
  );
}
