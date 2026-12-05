import { browserEnv } from "./theme";

/** The theme environment of this page. It is made once: the page is the only one there is. */
export const themeEnv = browserEnv(window);
