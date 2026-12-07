import { join, resolve } from "node:path";
import { createServer, type LogLevel, type ViteDevServer } from "vite";
import { devSite } from "./plugin";

/** The only address the dev site listens on: this computer, and no other. */
export const DEV_HOST = "127.0.0.1";
/** The port of the app's dev server. The e2e tests use another (5180), so that both can run. */
export const DEV_PORT = 5173;

export interface LaunchOptions {
  /** Must be `127.0.0.1`, which is the default. Anything else is refused. */
  readonly host?: string | undefined;
  /** Default 5173. When it is taken the launch fails: it never moves to another. */
  readonly port?: number | undefined;
  /** The repository's root. Default: where this file is, three folders up. */
  readonly repoRoot?: string | undefined;
  /** The `content/` folder. Default: `content/` of the repository. */
  readonly contentDir?: string | undefined;
  /** Takes one line of the terminal. Default: the console. */
  readonly log?: ((line: string) => void) | undefined;
  /** Vite's own log level. Default: Vite's. A test sets `silent`. */
  readonly logLevel?: LogLevel | undefined;
}

/**
 * Starts the app's dev server with the dev site in it (`npm run dev`): Vite's `createServer`
 * on `packages/app`, with `devSite()` as an extra plugin. Vite reads `packages/app/vite.config.ts`
 * itself and puts this plugin after the ones in it. A plugin cannot be added to that config
 * file: Vite bundles the file with its own bundler, which cannot read the TypeScript of the
 * workspace packages that the plugin imports (`e2e/support/serve-app.ts` is the same case).
 * That config, and `npm run dev -w packages/app`, which the e2e tests use, do not change, so
 * neither the e2e server nor `vite build` ever loads the plugin.
 */
export async function startDevSite(
  options: LaunchOptions = {},
): Promise<ViteDevServer> {
  const host = options.host ?? DEV_HOST;
  if (host !== DEV_HOST) {
    throw new Error(
      `the dev site listens on ${DEV_HOST} only, not on ${JSON.stringify(host)}: nothing else on the network may reach it`,
    );
  }
  const repoRoot = options.repoRoot ?? resolve(import.meta.dirname, "../../..");
  const log =
    options.log ??
    ((line: string) => {
      console.log(`dev site: ${line}`);
    });
  const server = await createServer({
    root: join(repoRoot, "packages", "app"),
    plugins: [
      devSite({
        contentDir: options.contentDir ?? join(repoRoot, "content"),
        log,
      }),
    ],
    server: { host, port: options.port ?? DEV_PORT, strictPort: true },
    ...(options.logLevel === undefined ? {} : { logLevel: options.logLevel }),
  });
  try {
    await server.listen();
  } catch (error) {
    await server.close();
    throw error;
  }
  return server;
}
