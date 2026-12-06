import { defineConfig, devices } from "@playwright/test";

// A fixed port, so the tests never reach another app by mistake.
const port = 5180;
const baseURL = `http://127.0.0.1:${String(port)}`;
const spikeURL = "http://127.0.0.1:5181/spike/index.html";
// The built app, with a fake of the site (e2e/vite.app.config.ts). e2e/support/offline-fixture.ts
// names the same port.
const builtURL = "http://127.0.0.1:5182/";

// Two runs. `npm run e2e` is the everyday run: Chromium only, at iPhone and desktop size, and
// not the spike. `npm run e2e:all` (E2E_ALL=1) adds WebKit at both sizes and the spike page:
// run it before a deploy. WebKit is about 70% of the time and most of the memory of a run.
const all = process.env.E2E_ALL === "1";

// The iPhone 14's own viewport (390 x 664) leaves out Safari's toolbars. The design
// page tests at its full screen size, 390 x 844, so the viewport is set to that.
const iPhone = {
  ...devices["iPhone 14"],
  viewport: { width: 390, height: 844 },
};

const chromium = [
  {
    name: "chromium-iphone",
    use: { ...iPhone, browserName: "chromium" as const },
  },
  {
    name: "chromium-desktop",
    use: { ...devices["Desktop Chrome"] },
  },
];

const webkit = [
  {
    name: "webkit-iphone",
    use: { ...iPhone, browserName: "webkit" as const },
  },
  {
    name: "webkit-desktop",
    use: { ...devices["Desktop Safari"] },
  },
];

export default defineConfig({
  testDir: "e2e",
  // The spike page is throwaway (docs/spike-checklist.md): its tests run in e2e:all only.
  testIgnore: all ? [] : ["spike.spec.ts"],
  fullyParallel: true,
  // Four browsers at a time: with one for every two cores a run took twice the memory for
  // 13 seconds less. `--workers` overrides it.
  workers: 4,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL },
  webServer: [
    {
      command: `npm run dev -w packages/app -- --port ${String(port)}`,
      url: baseURL,
      // Never reuse a server that is already running: it could be another app.
      reuseExistingServer: false,
    },
    ...(all
      ? [
          {
            // The spike (tools/spike): built, then shown under /spike/ as CloudFront does.
            // e2e/spike.spec.ts and tools/spike/vite.config.ts name the same port.
            command: "npm run spike:serve -w tools",
            url: spikeURL,
            reuseExistingServer: false,
          },
        ]
      : []),
    {
      // The built app (two builds, A and B, so that an update can be tested), under the fake
      // site of e2e/support/fake-api.ts.
      command:
        "npm run build:e2e -w packages/app && npx tsx e2e/support/serve-app.ts",
      url: builtURL,
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
  projects: all ? [...chromium, ...webkit] : chromium,
});
