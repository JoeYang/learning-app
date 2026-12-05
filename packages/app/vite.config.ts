import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    // The service worker keeps the app shell only (design 5.3): the page, its script and its
    // style. Everything else, the API, the items and the login page, always goes to the network.
    VitePWA({
      strategies: "generateSW",
      // A new version waits until `register-sw.ts` applies it, on a safe screen.
      registerType: "prompt",
      // The page registers the worker itself, and only in a production build.
      injectRegister: false,
      // The site is behind a login: the manifest must be fetched with the login cookies.
      useCredentials: true,
      manifest: {
        name: "Joe's Learning App",
        short_name: "Learning",
        start_url: "/",
        scope: "/",
        display: "standalone",
        // Preprint: the paper and the ink of Day.
        background_color: "#fdfdfb",
        theme_color: "#141414",
      },
      workbox: {
        // The login page must come from the server, so that an expired login shows it.
        globIgnores: ["login.html"],
        // A navigation is not answered from the cache by a fallback page.
        navigateFallback: null,
        // Nothing but the shell is cached: no runtime caching of /api/, /items/ or anything else.
        runtimeCaching: [],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: false,
      },
    }),
  ],
  define: {
    // Names the build, so that a page can say which version it runs and a test can tell two
    // builds apart. The build time when `APP_BUILD` is not set.
    __APP_VERSION__: JSON.stringify(
      loadEnv(mode, ".", "APP_BUILD").APP_BUILD ?? new Date().toISOString(),
    ),
  },
  server: {
    // Loopback only. Showing the app on the LAN is a choice made later.
    host: "127.0.0.1",
    // Fail when the port is taken, rather than moving to another one.
    strictPort: true,
  },
}));
