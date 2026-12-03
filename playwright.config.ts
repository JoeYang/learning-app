import { defineConfig, devices } from "@playwright/test";

// A fixed port, so the tests never reach another app by mistake.
const port = 5180;
const baseURL = `http://127.0.0.1:${String(port)}`;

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
  webServer: {
    command: `npm run dev -w packages/app -- --port ${String(port)}`,
    url: baseURL,
    // Never reuse a server that is already running: it could be another app.
    reuseExistingServer: false,
  },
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
