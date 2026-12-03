import { createPrivateKey } from "node:crypto";
import {
  GetParametersCommand,
  type GetParametersCommandOutput,
} from "@aws-sdk/client-ssm";
import type { Settings } from "./types";

/**
 * The part of the SSM client that the settings use. The real `SSMClient` fits it, and
 * so does a fake in a test.
 */
export interface SsmClient {
  send(command: GetParametersCommand): Promise<GetParametersCommandOutput>;
}

/** A container keeps its settings this long, so a new passcode works within minutes. */
export const keepSettingsFor = 300_000;

const prefixShape = /^(\/[A-Za-z0-9_.-]+)+$/;
const domainShape = /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/;
const keyPairIdShape = /^[A-Za-z0-9]{1,128}$/;

function failure(name: string, why: string): Error {
  return new Error(`the parameter ${name} ${why}`);
}

function parseSite(name: string, text: string) {
  let site: unknown;
  try {
    site = JSON.parse(text);
  } catch {
    throw failure(name, "is not JSON");
  }
  const { domain, keyPairId } =
    typeof site === "object" && site !== null
      ? (site as Record<string, unknown>)
      : {};
  if (typeof domain !== "string" || !domainShape.test(domain)) {
    throw failure(name, "needs a domain: a host name in lower case");
  }
  if (typeof keyPairId !== "string" || !keyPairIdShape.test(keyPairId)) {
    throw failure(name, "needs a keyPairId of letters and digits");
  }
  return { domain, keyPairId };
}

function checkKey(name: string, pem: string): void {
  try {
    if (createPrivateKey(pem).asymmetricKeyType === "rsa") {
      return;
    }
  } catch {
    // Said below, without the key or the reason, which may show part of it.
  }
  throw failure(name, "is not an RSA private key in PEM form");
}

/**
 * Reads the gate's settings from Parameter Store: `<prefix>/passcode-hash`,
 * `<prefix>/signing-key` and `<prefix>/site` (JSON with `domain` and `keyPairId`),
 * decrypted. A hash that is not there yet is null, and then nobody can log in. What it
 * read is kept for 300 seconds. A failure is never kept: the next call asks again.
 */
export function settingsReader(
  client: SsmClient,
  prefix: string,
  clock: () => number = Date.now,
): () => Promise<Settings> {
  const root = prefix.endsWith("/") ? prefix.slice(0, -1) : prefix;
  if (!prefixShape.test(root)) {
    throw new Error(
      "PARAMETER_PREFIX must be a path such as /learning-app, with no spaces",
    );
  }
  const names = {
    passcodeHash: `${root}/passcode-hash`,
    signingKey: `${root}/signing-key`,
    site: `${root}/site`,
  };
  let kept: { settings: Settings; until: number } | undefined;

  async function fetch(): Promise<Settings> {
    const output = await client.send(
      new GetParametersCommand({
        Names: Object.values(names),
        WithDecryption: true,
      }),
    );
    const values = new Map<string, string>();
    for (const { Name, Value } of output.Parameters ?? []) {
      if (Name !== undefined && Value !== undefined) {
        values.set(Name, Value);
      }
    }
    const need = (name: string): string => {
      const value = values.get(name);
      if (value === undefined || value === "") {
        throw failure(name, "is missing");
      }
      return value;
    };
    const { domain, keyPairId } = parseSite(names.site, need(names.site));
    const signingKey = need(names.signingKey);
    checkKey(names.signingKey, signingKey);
    const hash = values.get(names.passcodeHash);
    return {
      domain,
      keyPairId,
      signingKey,
      passcodeHash: hash === undefined || hash === "" ? null : hash,
    };
  }

  return async () => {
    if (kept !== undefined && clock() < kept.until) {
      return kept.settings;
    }
    const settings = await fetch();
    kept = { settings, until: clock() + keepSettingsFor };
    return settings;
  };
}
