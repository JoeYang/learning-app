import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    // Loopback only. Showing the app on the LAN is a choice made later.
    host: "127.0.0.1",
    // Fail when the port is taken, rather than moving to another one.
    strictPort: true,
  },
});
