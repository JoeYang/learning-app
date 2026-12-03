/**
 * What stops a test of the deploy tools from reaching AWS by mistake. vitest.setup.ts
 * swaps every function of node:child_process, and fetch, for one made here. Each refuses
 * the call and also writes it down, so that a test fails even when the code under test
 * catches the error (the smoke check does, by design).
 */

const noted: string[] = [];

/** A function that refuses to do what `what` names, and notes that it was asked. */
export function refuse(what: string): (...args: unknown[]) => never {
  return () => {
    const message = `${what} was called in a test: give the code a fake instead, so that nothing real runs`;
    noted.push(message);
    throw new Error(message);
  };
}

/** The refusals since the last call, and forget them. */
export function takeViolations(): string[] {
  return noted.splice(0);
}
