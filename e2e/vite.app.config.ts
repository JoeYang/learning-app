import { join } from "node:path";
import { defineConfig } from "vite";
import { fakeApi } from "./support/fake-api";

const app = join(import.meta.dirname, "..", "packages", "app");

// Shows the built app (build A of `npm run build:e2e -w packages/app`) with a fake of the site
// beside it (support/fake-api.ts). e2e/support/serve-app.ts starts it. The offline tests
// (e2e/service-worker.spec.ts and e2e/offline.spec.ts) run on it. The port is named in
// playwright.config.ts and in e2e/support/offline-fixture.ts.
export default defineConfig({
  root: app,
  // No fallback to index.html: an address that is not a file must answer 404, as S3 does.
  appType: "mpa",
  build: { outDir: "build/e2e-a" },
  plugins: [
    fakeApi({
      builds: {
        a: join(app, "build", "e2e-a"),
        b: join(app, "build", "e2e-b"),
      },
    }),
  ],
  preview: {
    // Loopback only, and a port of its own: the app's dev server has 5180, the spike 5181.
    host: "127.0.0.1",
    port: 5182,
    // Fail when the port is taken, rather than moving to another one.
    strictPort: true,
  },
});
