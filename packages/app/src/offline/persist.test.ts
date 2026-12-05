import { describe, expect, it, vi } from "vitest";
import { requestPersist } from "./persist";

describe("requestPersist", () => {
  it("asks when the storage is not persisted, and says granted", async () => {
    const persist = vi.fn(() => Promise.resolve(true));
    const result = await requestPersist({
      storage: { persisted: () => Promise.resolve(false), persist },
    });
    expect(result).toBe("granted");
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it("does not ask when the storage is persisted already", async () => {
    const persist = vi.fn(() => Promise.resolve(true));
    const result = await requestPersist({
      storage: { persisted: () => Promise.resolve(true), persist },
    });
    expect(result).toBe("persisted");
    expect(persist).not.toHaveBeenCalled();
  });

  it("says denied when the phone refuses", async () => {
    expect(
      await requestPersist({
        storage: {
          persisted: () => Promise.resolve(false),
          persist: () => Promise.resolve(false),
        },
      }),
    ).toBe("denied");
  });

  it("asks anyway when there is no persisted()", async () => {
    expect(
      await requestPersist({
        storage: { persist: () => Promise.resolve(true) },
      }),
    ).toBe("granted");
  });

  it("says unsupported when the API is missing", async () => {
    expect(await requestPersist({})).toBe("unsupported");
    expect(await requestPersist({ storage: {} })).toBe("unsupported");
  });

  it("says denied, and does not throw, when the API throws or rejects", async () => {
    expect(
      await requestPersist({
        storage: {
          persisted: () => {
            throw new Error("broken");
          },
          persist: () => Promise.resolve(true),
        },
      }),
    ).toBe("denied");
    expect(
      await requestPersist({
        storage: {
          persisted: () => Promise.resolve(false),
          persist: () => Promise.reject(new Error("broken")),
        },
      }),
    ).toBe("denied");
  });
});
