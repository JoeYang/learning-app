import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles/preprint.css";
import "./styles/app.css";
import { browserEnv, initTheme } from "./theme";

// The theme is on the page before the first render, so that Night never flashes as Day.
initTheme(browserEnv(window));

const root = document.getElementById("root");
if (root === null) throw new Error("index.html has no #root element");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
