import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    port: 5173,
    // Local development: forward /api/auth/* to the auth service, exactly like the
    // Vercel rewrite does in production. Keeps the refresh cookie first-party.
    proxy: {
      "/api/auth": {
        target: "http://localhost:5000",
      },
    },
  },
});
