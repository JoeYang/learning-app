import { useState, type ReactNode } from "react";
import type { Theme } from "@joes-learning-app/schema";
import { appliedTheme, browserEnv, toggleTheme } from "../theme";

/** The environment of this page. It is made once: the page is the only one there is. */
const env = browserEnv(window);

/** The top bar: the title, what the screen adds on the right, and the one-tap Night switch. */
export function TopBar({ title, right }: { title: string; right?: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => appliedTheme(env));
  return (
    <header className="topbar">
      <p className="topbar__title">{title}</p>
      <div className="topbar__side">
        {right}
        <button
          type="button"
          className="icon-btn"
          aria-label="Night"
          aria-pressed={theme === "night"}
          onClick={() => {
            setTheme(toggleTheme(env).theme);
          }}
        >
          <span aria-hidden="true">☾</span>
        </button>
      </div>
    </header>
  );
}
