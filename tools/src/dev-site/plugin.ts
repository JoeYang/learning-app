import type { Plugin, ViteDevServer } from "vite";
import { createDevSite, type DevSiteOptions } from "./dev-site";

/**
 * The name of the plugin, and the one string that marks it. `e2e/dev-site.spec.ts` looks for it
 * in the built app and must not find it: the plugin belongs to the dev server of `npm run dev`
 * and to nothing else.
 */
export const DEV_SITE_PLUGIN = "learning-app-dev-site";

/** A Vite plugin whose `configureServer` is a plain async function, which a test can call. */
export interface DevSitePlugin extends Plugin {
  readonly name: typeof DEV_SITE_PLUGIN;
  readonly apply: "serve";
  configureServer(server: ViteDevServer): Promise<void>;
}

/**
 * A Vite plugin that stands in for the site on the dev server: the API and the item files (see
 * `createDevSite`). It runs for `serve` only, never for a build. It puts its middleware on
 * the server as `configureServer` runs, which is before Vite's own middlewares, so that Vite's
 * fallback to the app's page cannot answer `/api/...` or `/items/...` first. The hook returns
 * nothing for the same reason: a function that it returned would run after Vite's.
 */
export function devSite(options: DevSiteOptions): DevSitePlugin {
  const site = createDevSite(options);
  return {
    name: DEV_SITE_PLUGIN,
    apply: "serve",
    async configureServer(server) {
      await site.seed();
      const count = (await site.store.listItems()).length;
      options.log(
        `serving ${String(count)} ${count === 1 ? "item" : "items"} from content/`,
      );
      server.middlewares.use(site.middleware);
    },
  };
}
