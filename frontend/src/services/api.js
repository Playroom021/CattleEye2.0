import axios from "axios";
import { auth } from "../auth/client.js";

// Axios instance for the FastAPI backend (/predict, /history ...).
const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL,
});

// 1) Attach the access token to every request
api.interceptors.request.use((config) => {
    if (auth.accessToken) {
        config.headers.Authorization = `Bearer ${auth.accessToken}`;
    }
    return config;
});

// 2) If the token expired (401): refresh once, then retry the same request
api.interceptors.response.use(
    (res) => res,
    async (error) => {
        const original = error.config;

        if (error.response?.status === 401 && original && !original._retried) {
            original._retried = true;
            try {
                await auth.refresh();
                original.headers.Authorization = `Bearer ${auth.accessToken}`;
                return api(original);
            } catch (e) {
                // Refresh refused -> the session is really over
                if (e.status === 401 || e.status === 403) auth.clear();
            }
        }
        return Promise.reject(error);
    }
);

export default api;
