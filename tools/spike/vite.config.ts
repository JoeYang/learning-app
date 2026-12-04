import { defineConfig } from "vite";

// Shows the built spike (tools/spike/dist) the way CloudFront does: under /spike/. The
// browser tests (e2e/spike.spec.ts, playwright.config.ts) use this port.
export default defineConfig({
  root: import.meta.dirname,
  base: "/spike/",
  // No fallback to index.html: an address that is not a file must answer 404, as S3 does,
  // or the offline tests would think that a missing file was found.
  appType: "mpa",
  preview: {
    // Loopback only, and a port of its own: the app's dev server has 5180.
    host: "127.0.0.1",
    port: 5181,
    // Fail when the port is taken, rather than moving to another one.
    strictPort: true,
  },
});
