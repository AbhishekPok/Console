import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development the browser talks to Vite; /api and /auth are proxied to the FastAPI backend,
// so the session cookie stays on one origin and no token ever reaches the browser.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:8000",
      "/auth": "http://localhost:8000",
    },
  },
});
