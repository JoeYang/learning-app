import { TriesError, type Tries } from "../types";

/**
 * Counts of wrong tries kept in memory, the way the table keeps them: each call is
 * atomic, but a call waits before it runs, so calls started together really overlap.
 * For tests only.
 */
export class MemoryTries implements Tries {
  readonly counts = new Map<string, number>();
  /** The `until` each key was last reserved with. */
  readonly untils = new Map<string, number>();
  /** Every call, in the order it ran: "take address#1.2.3.4#9" and so on. */
  readonly calls: string[] = [];
  /** While true, every call fails as a table that is down would. */
  down = false;
  /** Makes a single call fail: given the call's name and key, answer true to fail it. */
  failWhen: ((call: "take" | "give", key: string) => boolean) | undefined;

  async take(key: string, cap: number, until: number): Promise<boolean> {
    await this.arrive("take", key);
    const used = this.counts.get(key) ?? 0;
    if (used >= cap) {
      return false;
    }
    this.counts.set(key, used + 1);
    this.untils.set(key, until);
    return true;
  }

  async give(key: string): Promise<void> {
    await this.arrive("give", key);
    const used = this.counts.get(key) ?? 0;
    this.counts.set(key, Math.max(0, used - 1));
  }

  /** What is counted now, for every key that has a count above 0. */
  used(): Record<string, number> {
    return Object.fromEntries(
      [...this.counts].filter(([, count]) => count > 0),
    );
  }

  private async arrive(call: "take" | "give", key: string): Promise<void> {
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
    this.calls.push(`${call} ${key}`);
    if (this.down || this.failWhen?.(call, key) === true) {
      throw new TriesError("the table did not answer");
    }
  }
}
