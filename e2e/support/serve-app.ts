import { preview } from "vite";
import config from "../vite.app.config";

/**
 * Starts `vite preview` with the config of `e2e/vite.app.config.ts`. It runs under tsx and not
 * through `vite preview --config`, because Vite loads a config file with its own bundler,
 * which cannot read the TypeScript of the workspace packages that the fake site imports.
 */
const server = await preview({ ...config, configFile: false });
server.printUrls();
