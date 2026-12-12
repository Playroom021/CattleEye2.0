import { BrowserRouter, Routes, Route } from "react-router-dom";

import ProtectedRoute from "./components/ProtectedRoute";

import Home from "./pages/Home";
import History from "./pages/History";
import Store from "./pages/Store";
import TeamPage from "./pages/TeamPage";

import Login from "./pages/Login";
import Register from "./pages/Register";
import VerifyEmail from "./pages/VerifyEmail";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Account from "./pages/Account";

export default function App() {

    return (

        <BrowserRouter>

            <Routes>

                {/* ---------- Public ---------- */}
                <Route path="/" element={<Home />} />
                <Route path="/store" element={<Store />} />
                <Route path="/TeamPage" element={<TeamPage />} />

                {/* ---------- Authentication pages ---------- */}
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/verify-email" element={<VerifyEmail />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />

                {/* ---------- Logged-in only ---------- */}
                <Route
                    path="/history"
                    element={<ProtectedRoute><History /></ProtectedRoute>}
                />
                <Route
                    path="/account"
                    element={<ProtectedRoute><Account /></ProtectedRoute>}
                />

                {/* <Route path="/analytics" element={<Analytics />} /> */}

            </Routes>

        </BrowserRouter>

    );

}
