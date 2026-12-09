import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ServicesContext, createServices } from "./services";
import "./styles/preprint.css";
import "./styles/app.css";
import { initTheme } from "./theme";
import { themeEnv } from "./themeEnv";
import {
  applyUpdateBeforeStart,
  registerServiceWorker,
} from "./offline/register-sw";
import { appVersion } from "./version";

// The theme is on the page before the first render, so that Night never flashes as Day.
initTheme(themeEnv);

const root = document.getElementById("root");
if (root === null) throw new Error("index.html has no #root element");
// Which build this page runs: a test reads it to see that an update took.
root.dataset.appVersion = appVersion;
// A waiting version takes over before the app starts, when the page opens on Home: the page
// then reloads on it, and the app starts there.
void applyUpdateBeforeStart().then((reloading) => {
  if (reloading) return;
  registerServiceWorker();
  createRoot(root).render(
    <StrictMode>
      <ServicesContext value={createServices()}>
        <App />
      </ServicesContext>
    </StrictMode>,
  );
});
