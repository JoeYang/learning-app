import { describe, expect, it, vi } from "vitest";
import { runTool } from "./tools";
import { StudyError } from "./types";

describe("runTool", () => {
  it("answers ok and the text of a task that works", async () => {
    expect(await runTool(() => Promise.resolve("done"))).toEqual({
      ok: true,
      text: "done",
    });
  });

  it("answers not ok and the message of a StudyError", async () => {
    expect(
      await runTool(() =>
        Promise.reject(new StudyError("not-found", "no item x")),
      ),
    ).toEqual({ ok: false, text: "no item x" });
  });

  it("says internal error for anything else, and logs the name and the frames but not the message", async () => {
    const log = vi.fn();
    const outcome = await runTool(
      () => Promise.reject(new TypeError("token abc-123456 is bad")),
      log,
    );
    expect(outcome).toEqual({
      ok: false,
      text: "internal error: this is a fault of the study server, not of the request. See its log (stderr).",
    });
    const logged = log.mock.calls.map((call) => String(call[0])).join("\n");
    expect(logged).toContain("TypeError");
    expect(logged).not.toContain("abc-123456");
  });

  it("copes with a thing that is not an error", async () => {
    const outcome = await runTool(
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
      () => Promise.reject("boom"),
      vi.fn(),
    );
    expect(outcome.ok).toBe(false);
    expect(outcome.text).toContain("internal error");
  });
});
