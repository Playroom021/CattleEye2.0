import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import AuthShell from "../components/AuthShell";
import { ui } from "../components/authUi";
import { errorMessage } from "../utils";

// The e-mail link opens: /verify-email?token=...
export default function VerifyEmail() {
  const { auth } = useAuth();
  const [params] = useSearchParams();
  const called = useRef(false); // StrictMode runs effects twice in dev: call the API only once
  const [state, setState] = useState({ status: "loading", message: "" });

  useEffect(() => {
    if (called.current) return;
    called.current = true;
    const token = params.get("token");
    if (!token) {
      setState({ status: "error", message: "Verification token is missing." });
      return;
    }
    auth.verifyEmail(token)
      .then((r) => setState({ status: "ok", message: r.message }))
      .catch((e) => setState({ status: "error", message: errorMessage(e) }));
  }, [auth, params]);

  return (
    <AuthShell title="Email verification">
      {state.status === "loading" && <p className={ui.muted}>Verifying…</p>}
      {state.status === "ok" && (
        <>
          <div className={ui.ok}>{state.message}</div>
          <p className={ui.muted}><Link className={ui.link} to="/login">Go to login</Link></p>
        </>
      )}
      {state.status === "error" && (
        <>
          <div className={ui.error}>{state.message}</div>
          <p className={ui.muted}>
            <Link className={ui.link} to="/login">Back to login</Link> – you can request a new link there.
          </p>
        </>
      )}
    </AuthShell>
  );
}
