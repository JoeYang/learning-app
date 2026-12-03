import { scryptSync } from "node:crypto";

/**
 * A stored passcode hash made at the lowest cost that passcode.ts allows, so that tests
 * which try a passcode many times stay quick. For tests only: it is made at run time and
 * nothing of it is kept in the repo.
 */
export function quickHash(passcode: string): string {
  const salt = Buffer.from("0123456789abcdef");
  const digest = scryptSync(passcode, salt, 32, { N: 1024, r: 8, p: 1 });
  return `scrypt$1024$8$1$${salt.toString("base64")}$${digest.toString("base64")}`;
}
