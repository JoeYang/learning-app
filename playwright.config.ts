import { defineConfig, devices } from "@playwright/test";

// A fixed port, so the tests never reach another app by mistake.
const port = 5180;
const baseURL = `http://127.0.0.1:${String(port)}`;
const spikeURL = "http://127.0.0.1:5181/spike/index.html";
// The built app, with a fake of the site (e2e/vite.app.config.ts). e2e/support/offline-fixture.ts
// names the same port.
const builtURL = "http://127.0.0.1:5182/";

// The iPhone 14's own viewport (390 x 664) leaves out Safari's toolbars. The design
// page tests at its full screen size, 390 x 844, so the viewport is set to that.
const iPhone = {
  ...devices["iPhone 14"],
  viewport: { width: 390, height: 844 },
};

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL },
  webServer: [
    {
      command: `npm run dev -w packages/app -- --port ${String(port)}`,
      url: baseURL,
      // Never reuse a server that is already running: it could be another app.
      reuseExistingServer: false,
    },
    {
      // The spike (tools/spike): built, then shown under /spike/ as CloudFront does.
      // e2e/spike.spec.ts and tools/spike/vite.config.ts name the same port.
      command: "npm run spike:serve -w tools",
      url: spikeURL,
      reuseExistingServer: false,
    },
    {
      // The built app (two builds, A and B, so that an update can be tested), under the fake
      // site of e2e/support/fake-api.ts.
      command:
        "npm run build:e2e -w packages/app && npm exec -w packages/app -- vite preview --config ../../e2e/vite.app.config.ts",
      url: builtURL,
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
  projects: [
    {
      name: "chromium-iphone",
      use: { ...iPhone, browserName: "chromium" },
    },
    {
      name: "webkit-iphone",
      use: { ...iPhone, browserName: "webkit" },
    },
    {
      name: "chromium-desktop",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "webkit-desktop",
      use: { ...devices["Desktop Safari"] },
    },
  ],
});
