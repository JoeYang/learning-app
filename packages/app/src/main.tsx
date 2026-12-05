import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ServicesContext, createServices } from "./services";
import "./styles/preprint.css";
import "./styles/app.css";
import { initTheme } from "./theme";
import { themeEnv } from "./themeEnv";

// The theme is on the page before the first render, so that Night never flashes as Day.
initTheme(themeEnv);

const root = document.getElementById("root");
if (root === null) throw new Error("index.html has no #root element");
createRoot(root).render(
  <StrictMode>
    <ServicesContext value={createServices()}>
      <App />
    </ServicesContext>
  </StrictMode>,
);
