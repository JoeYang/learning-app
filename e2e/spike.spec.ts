import { expect, test, type Page } from "@playwright/test";

// The spike has a server of its own (tools/spike/vite.config.ts), apart from the app's.
test.use({ baseURL: "http://127.0.0.1:5181" });

const address = "/spike/index.html";

// A test that ends while a sound plays leaves its audio stream open. When many do (a run
// is 100 tests at once), the browser's audio stops keeping time: sounds stall, and seeks
// never finish. So each test stops the sounds that it started, in every frame.
test.afterEach(async ({ page }) => {
  for (const frame of page.frames()) {
    await frame
      .evaluate(() => {
        for (const audio of document.querySelectorAll("audio")) {
          audio.pause();
        }
      })
      .catch(() => undefined);
  }
});

declare global {
  interface Window {
    /** The media session handlers that the page set, caught by an init script. */
    __handlers?: Record<string, ((details: object) => unknown) | null>;
    /** The wake locks that the page took from the fake of an init script. */
    __locks?: { released: boolean; release: () => Promise<void> }[];
    /** Set to make the fake wake lock refuse. */
    __refuseWakeLock?: boolean;
  }
}

/**
 * An init script: a wake lock that records what the page asks of it, as the phone's would
 * (it is released by the browser when the page goes to the back, which a test does with
 * release()). Headless browsers differ on the real one.
 */
function fakeWakeLock() {
  class Lock extends EventTarget {
    released = false;
    release() {
      if (!this.released) {
        this.released = true;
        this.dispatchEvent(new Event("release"));
      }
      return Promise.resolve();
    }
  }
  const locks: Lock[] = [];
  window.__locks = locks;
  Object.defineProperty(Navigator.prototype, "wakeLock", {
    configurable: true,
    value: {
      request: () => {
        if (window.__refuseWakeLock) {
          return Promise.reject(new DOMException("refused", "NotAllowedError"));
        }
        const lock = new Lock();
        locks.push(lock);
        return Promise.resolve(lock);
      },
    },
  });
}

/** The fake wake locks that the page has taken, and whether each is let go. */
const lockStates = (page: Page) =>
  page.evaluate(() => (window.__locks ?? []).map((lock) => lock.released));

/**
 * An init script: catches the handlers that the page gives the media session, so that a
 * test can call them as the lock screen would.
 */
function catchMediaHandlers() {
  const session = navigator.mediaSession;
  const caught: Record<string, ((details: object) => unknown) | null> = {};
  window.__handlers = caught;
  const original = session.setActionHandler.bind(session);
  session.setActionHandler = (action, handler) => {
    caught[action] = handler as ((details: object) => unknown) | null;
    original(action, handler);
  };
}

/**
 * Calls a media session handler of the page, as the lock screen would. Like the lock
 * screen it does not wait for what the handler returns (play() answers when the sound
 * has started).
 */
async function pressLockScreen(page: Page, action: string, details = {}) {
  await page.evaluate(
    ([name, given]) => {
      void window.__handlers?.[String(name)]?.(given as object);
    },
    [action, details] as const,
  );
}

/** The seconds that the page shows for the listen. */
async function listenTime(page: Page): Promise<number> {
  const text = await page.locator("#listen-time").textContent();
  return Number.parseFloat(text ?? "0");
}

/** The listen's own position, and whether it is paused or seeking, read from the audio element. */
const listenAudio = (page: Page) =>
  page.evaluate(() => {
    const audio = document.querySelector<HTMLAudioElement>("#listen");
    return {
      time: audio?.currentTime ?? -1,
      paused: audio?.paused ?? true,
      seeking: audio?.seeking ?? false,
    };
  });

/** Waits until the listen has finished a seek. */
const listenSettled = (page: Page) =>
  expect
    .poll(async () => (await listenAudio(page)).seeking, { timeout: 15_000 })
    .toBe(false);

/** Plays the listen, and taps again when it has not started within a few seconds. */
async function startListen(page: Page): Promise<void> {
  const state = page.locator("#listen-state");
  await expect(async () => {
    if ((await state.textContent()) !== "playing") {
      await page.getByRole("button", { name: "Play listen" }).click();
    }
    await expect(state).toHaveText("playing", { timeout: 4000 });
  }).toPass({ timeout: 20_000 });
}

/** The seconds that the page shows for the frame's sound. */
async function playTime(page: Page): Promise<number> {
  const text = await page.locator("#r-time").textContent();
  return Number.parseFloat(text ?? "0");
}

/**
 * Taps Play until the sound starts, as a person would (R4 counts exactly this). One tap is
 * enough nearly every time. Playwright's WebKit on Linux sometimes fails to load the sound
 * when the machine is busy (error code 4); the item loads it again on the next tap.
 */
async function startSound(page: Page): Promise<void> {
  const play = page
    .frameLocator("#item")
    .getByRole("button", { name: "Play", exact: true });
  const sound = page.locator("#r-sound");
  await expect(async () => {
    if (!(await sound.textContent())?.startsWith("started")) {
      await play.click();
    }
    await expect(sound).toHaveText(/^started after/, { timeout: 2000 });
  }).toPass({ timeout: 15_000 });
}

test("the item loads in a frame that has no origin and reaches nothing of the page", async ({
  page,
  context,
}) => {
  // Something for the frame to be refused: a cookie, and storage, of the page itself.
  await context.addCookies([
    { name: "secret", value: "of-the-page", url: "http://127.0.0.1:5181" },
  ]);
  await page.goto(address);
  expect(await page.evaluate(() => document.cookie)).toContain("of-the-page");

  const frame = page.locator("#item");
  await expect(frame).toHaveAttribute("sandbox", "allow-scripts");
  await expect(frame).toHaveAttribute("src", /^blob:/);

  // What the frame says of itself, and what the browser says of its message.
  await expect(page.locator("#r-origin")).toHaveText("null");
  await expect(page.locator("#r-message-origin")).toHaveText("null");
  await expect(page.locator("#r-protocol")).toHaveText("blob:");
  await expect(page.locator("#r-cookies")).toContainText("blocked");
  await expect(page.locator("#r-storage")).toContainText("blocked");
  await expect(page.locator("#r-parent")).toContainText("blocked");
  // The frame never reported the value of the cookie.
  await expect(page.locator("body")).not.toContainText("of-the-page");
});

test("a tap on Play starts the sound, the page shows the taps, and the time moves on", async ({
  page,
}) => {
  await page.goto(address);
  await startSound(page);

  await expect(page.locator("#r-sound")).toHaveText(
    /^started after [123] taps?$/,
  );
  await expect(page.locator("#r-taps")).toHaveText(/^[123]$/);
  await expect.poll(() => playTime(page)).toBeGreaterThan(1);
  const first = await playTime(page);
  await expect.poll(() => playTime(page)).toBeGreaterThan(first);
});

// The item's second button plays the sound from the big data address as it is. It is for the
// phone, and has no test here: Playwright's WebKit refuses a data address of this size
// (NotSupportedError). When a test tried it, the sound failed now and then (code 4) in
// later tests of the same browser, which made the whole run unreliable.

test("Stop stops the sound", async ({ page }) => {
  await page.goto(address);
  await startSound(page);
  await expect.poll(() => playTime(page)).toBeGreaterThan(0.5);
  await page
    .frameLocator("#item")
    .getByRole("button", { name: "Stop" })
    .click();
  await expect(page.locator("#r-sound")).toHaveText("stopped");
  const stopped = await playTime(page);
  await page.waitForTimeout(1200);
  expect(await playTime(page)).toBe(stopped);
});

test("a message from any window but the frame is ignored", async ({ page }) => {
  await page.goto(address);
  await expect(page.locator("#r-origin")).toHaveText("null");
  // A second frame, of the page's own origin, says that the sound started after 7 taps.
  await page.evaluate(() => {
    const other = document.createElement("iframe");
    other.srcdoc =
      "<script>parent.postMessage({ type: 'sound', taps: 7 }, '*');</script>";
    document.body.append(other);
  });
  await expect(page.locator("#log")).toHaveValue(
    /ignored a message from another window/,
  );
  // (The sound may have failed to load by now, on its own: that is not what is tested.)
  await expect(page.locator("#r-sound")).not.toContainText("7 taps");
  // The page itself is no better a source.
  await page.evaluate(() => {
    window.postMessage({ type: "tap", count: 99 }, "*");
  });
  await expect(page.locator("#log")).toHaveValue(
    /ignored a message from another window[\s\S]*ignored a message from another window/,
  );
  await expect(page.locator("#r-taps")).toHaveText("0");
});

test("the item is saved with its date, and the next visit uses the saved copy", async ({
  page,
}) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    asked.push(new URL(request.url()).pathname);
  });
  await page.goto(address);
  await expect(page.locator("#item-state")).toContainText("Item saved");
  await expect(page.locator("#item-state")).toContainText(/\d{4}-\d{2}-\d{2}/);
  const fetched = asked.filter((path) => path === "/spike/item.html").length;
  expect(fetched).toBe(1);

  await page.reload();
  await expect(page.locator("#r-origin")).toHaveText("null");
  expect(asked.filter((path) => path === "/spike/item.html")).toHaveLength(1);
});

test.describe("an item that cannot be fetched", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/spike/item.html", (route) =>
      route.fulfill({ status: 404, body: "not found" }),
    );
  });

  test("shows Item not saved, and no frame, when there is no saved copy", async ({
    page,
  }) => {
    await page.goto(address);
    await expect(page.locator("#item-state")).toHaveText("Item not saved");
    await expect(page.locator("#item")).toHaveCount(0);
    await expect(page.locator("#log")).toHaveValue(/item.html answered 404/);
  });
});

test("shows Item not saved when the connection fails", async ({ page }) => {
  await page.route("**/spike/item.html", (route) =>
    route.abort("connectionrefused"),
  );
  await page.goto(address);
  await expect(page.locator("#item-state")).toHaveText("Item not saved");
  await expect(page.locator("#item")).toHaveCount(0);
});

/** Waits until the worker controls the page and has every file. */
async function offlineReady(page: Page) {
  await expect(page.locator("#status")).toHaveText("Offline ready");
}

test.describe("with the network off", () => {
  test("the page comes from the service worker, the frame loads and the sound starts", async ({
    page,
    context,
  }) => {
    await page.goto(address);
    await offlineReady(page);
    await expect(page.locator("#r-origin")).toHaveText("null");

    await context.setOffline(true);
    await page.reload();

    // With no network, only the worker can have answered.
    expect(
      await page.evaluate(() => navigator.serviceWorker.controller),
    ).not.toBeNull();
    await offlineReady(page);
    await expect(page.locator("#item-state")).toContainText("Item saved");
    await expect(page.locator("#r-origin")).toHaveText("null");
    await expect(page.locator("#r-protocol")).toHaveText("blob:");
    await startSound(page);
    await expect.poll(() => playTime(page)).toBeGreaterThan(1);
  });

  test("the folder address, and an address with a query, come from the worker as well", async ({
    page,
    context,
  }) => {
    await page.goto(address);
    await offlineReady(page);
    await context.setOffline(true);
    await page.goto("/spike/");
    await expect(page.locator("h1")).toHaveText("Spike: offline and audio");
    await page.goto(`${address}?from=home-screen`);
    await expect(page.locator("h1")).toHaveText("Spike: offline and audio");
  });

  test("a file that was never kept is not made up: it fails", async ({
    page,
    context,
  }) => {
    await page.goto(address);
    await offlineReady(page);
    await context.setOffline(true);
    const outcome = await page.evaluate(async () => {
      try {
        const answer = await fetch("/spike/never-kept.txt");
        return `answered ${String(answer.status)}`;
      } catch (error) {
        return error instanceof Error ? error.name : "failed";
      }
    });
    expect(outcome).toBe("TypeError");
  });

  test("shows Item not saved, and no frame, when the saved item and its cache entry are gone", async ({
    page,
    context,
  }) => {
    await page.goto(address);
    await offlineReady(page);
    await expect(page.locator("#r-origin")).toHaveText("null");

    await page.evaluate(async () => {
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.deleteDatabase("spike");
        request.onsuccess = () => {
          resolve();
        };
        request.onerror = () => {
          reject(request.error ?? new Error("the database was not deleted"));
        };
        request.onblocked = () => {
          reject(new Error("the database is still open"));
        };
      });
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        await cache.delete(new URL("item.html", location.href));
      }
    });
    await context.setOffline(true);
    await page.reload();

    await expect(page.locator("#item-state")).toHaveText("Item not saved");
    await expect(page.locator("#item")).toHaveCount(0);
    // The page itself still comes from the worker, and says what it lacks.
    await expect(page.locator("#status")).toContainText("missing item.html");
    await expect(page.locator("#log")).toHaveValue(/item: not saved/);
  });

  test("a saved item that cannot be read falls back to the file", async ({
    page,
  }) => {
    await page.goto(address);
    await expect(page.locator("#r-origin")).toHaveText("null");
    // A database of the same name, at a newer version, with the store of items gone.
    await page.evaluate(async () => {
      await new Promise<void>((resolve) => {
        const request = indexedDB.deleteDatabase("spike");
        request.onsuccess = () => {
          resolve();
        };
      });
      await new Promise<void>((resolve) => {
        const request = indexedDB.open("spike", 2);
        request.onsuccess = () => {
          request.result.close();
          resolve();
        };
      });
    });
    await page.reload();
    await expect(page.locator("#r-origin")).toHaveText("null");
    await expect(page.locator("#log")).toHaveValue(
      /the saved copy could not be read/,
    );
  });
});

test("the worker answers a range request for the listen with a slice", async ({
  page,
}) => {
  await page.goto(address);
  await offlineReady(page);
  const answers = await page.evaluate(async () => {
    const ask = async (range: string) => {
      const answer = await fetch("/spike/listen.wav", {
        headers: { Range: range },
      });
      return {
        status: answer.status,
        range: answer.headers.get("Content-Range"),
        bytes: (await answer.arrayBuffer()).byteLength,
      };
    };
    return [
      await ask("bytes=100-199"),
      await ask("bytes=-50"),
      await ask("bytes=99999999-"),
    ];
  });
  const size = 44 + 180 * 8000;
  expect(answers).toEqual([
    { status: 206, range: `bytes 100-199/${String(size)}`, bytes: 100 },
    {
      status: 206,
      range: `bytes ${String(size - 50)}-${String(size - 1)}/${String(size)}`,
      bytes: 50,
    },
    { status: 416, range: `bytes */${String(size)}`, bytes: 0 },
  ]);
});

test.describe("the listen (R1)", () => {
  test("plays from the worker's cache with the network off, and has lock-screen controls", async ({
    page,
    context,
  }) => {
    await page.addInitScript(catchMediaHandlers);
    await page.goto(address);
    await offlineReady(page);
    await context.setOffline(true);
    await page.reload();
    await offlineReady(page);

    await startListen(page);
    await expect(page.locator("#listen-state")).toHaveText("playing", {
      timeout: 15_000,
    });
    // Playing, and moving on: how far it gets is the engine's, which stalls now and then
    // when the machine is busy.
    await expect
      .poll(() => listenTime(page), { timeout: 15_000 })
      .toBeGreaterThan(0);
    expect(
      await page.evaluate(() => navigator.mediaSession.metadata?.title),
    ).toBe("Spike listen");
    expect(
      await page.evaluate(() => Object.keys(window.__handlers ?? {}).sort()),
    ).toEqual(["pause", "play", "seekbackward", "seekforward", "stop"]);
  });

  // What the controls do to the audio element is the page's own, so these run with no
  // service worker: Chromium's media stack sometimes never finishes a seek that is
  // answered by a worker that took over in the middle of loading the sound. They read the
  // audio element itself, not what the page shows, which comes later when the machine is
  // busy.
  test.describe("the controls", () => {
    test.use({ serviceWorkers: "block" });

    test("each lock-screen control does its job, and each call is logged with its time", async ({
      page,
    }) => {
      await page.addInitScript(catchMediaHandlers);
      await page.goto(address);
      await startListen(page);
      await expect(page.locator("#listen-state")).toHaveText("playing", {
        timeout: 15_000,
      });

      // Each control waits for the seek before it to finish: Playwright's WebKit on Linux
      // plays on after a seek that a pause came in the middle of.
      await pressLockScreen(page, "seekforward", { seekOffset: 30 });
      await listenSettled(page);
      expect((await listenAudio(page)).time).toBeGreaterThanOrEqual(30);
      await pressLockScreen(page, "seekbackward", { seekOffset: 20 });
      await listenSettled(page);
      const back = (await listenAudio(page)).time;
      expect(back).toBeGreaterThanOrEqual(10);
      expect(back).toBeLessThan(25);
      await pressLockScreen(page, "pause");
      await expect
        .poll(async () => (await listenAudio(page)).paused)
        .toBe(true);
      await pressLockScreen(page, "play");
      await expect
        .poll(async () => (await listenAudio(page)).paused)
        .toBe(false);
      await pressLockScreen(page, "stop");
      await listenSettled(page);
      await expect
        .poll(() => listenAudio(page))
        .toMatchObject({ time: 0, paused: true });

      for (const action of [
        "seekforward",
        "seekbackward",
        "pause",
        "play",
        "stop",
      ]) {
        await expect(page.locator("#log")).toHaveValue(
          new RegExp(`R1 media session action: ${action} at \\d+\\.\\d s`),
        );
      }
    });

    test("a seek without an offset moves by 10 seconds", async ({ page }) => {
      await page.addInitScript(catchMediaHandlers);
      await page.goto(address);
      await startListen(page);
      await expect(page.locator("#listen-state")).toHaveText("playing", {
        timeout: 15_000,
      });
      await pressLockScreen(page, "pause");
      await expect
        .poll(async () => (await listenAudio(page)).paused)
        .toBe(true);
      const before = (await listenAudio(page)).time;
      await pressLockScreen(page, "seekforward");
      await listenSettled(page);
      const after = (await listenAudio(page)).time;
      expect(after - before).toBeCloseTo(10, 0);
    });
  });

  test("a browser with no media session says so, and the listen still plays", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "mediaSession", {
        value: undefined,
        configurable: true,
      });
    });
    await page.goto(address);
    await expect(page.locator("#log")).toHaveValue(
      /R1 media session API: not supported/,
    );
    await startListen(page);
    await expect(page.locator("#listen-state")).toHaveText("playing");
  });

  test("a listen that cannot load says so", async ({ page }) => {
    await page.goto(address);
    await page.evaluate(() => {
      const audio = document.querySelector<HTMLAudioElement>("#listen");
      if (audio) {
        audio.src = "never-kept.wav";
      }
    });
    await expect(page.locator("#listen-state")).toHaveText(/^failed/);
    await expect(page.locator("#log")).toHaveValue(/R1 listen: failed/);
  });
});

test.describe("the screen kept on for a deck (R1)", () => {
  const log = (page: Page) => page.locator("#log");
  const keepButton = (page: Page) =>
    page.getByRole("button", { name: /Keep screen on|Let the screen sleep/ });

  test("the deck takes a wake lock when its sound starts, and lets it go on Stop", async ({
    page,
  }) => {
    await page.addInitScript(fakeWakeLock);
    await page.goto(address);
    await expect(log(page)).toHaveValue(/R1 wake lock API: present/);
    expect(await lockStates(page)).toEqual([]);

    await startSound(page);
    await expect.poll(() => lockStates(page)).toEqual([false]);
    await expect(log(page)).toHaveValue(
      /R1 wake lock: taken \(the deck's sound started\)/,
    );
    await expect(keepButton(page)).toHaveText("Let the screen sleep");

    await page
      .frameLocator("#item")
      .getByRole("button", { name: "Stop" })
      .click();
    await expect.poll(() => lockStates(page)).toEqual([true]);
    await expect(log(page)).toHaveValue(
      /R1 wake lock: released \(the deck stopped\)/,
    );
    await expect(keepButton(page)).toHaveText("Keep screen on");
  });

  test("takes it again when the page returns to the front", async ({
    page,
  }) => {
    await page.addInitScript(fakeWakeLock);
    await page.goto(address);
    await startSound(page);
    await expect.poll(() => lockStates(page)).toEqual([false]);

    // The phone lets go of the lock when the page goes to the back.
    await page.evaluate(async () => {
      await window.__locks?.[0]?.release();
    });
    await expect(log(page)).toHaveValue(
      /R1 wake lock: released \(by the browser\)/,
    );
    // And the page comes back to the front.
    await page.evaluate(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect.poll(() => lockStates(page)).toEqual([true, false]);
    await expect(log(page)).toHaveValue(
      /R1 wake lock: taken \(the page came back to the front\)/,
    );
  });

  test("does not take it again for a deck that was stopped", async ({
    page,
  }) => {
    await page.addInitScript(fakeWakeLock);
    await page.goto(address);
    await startSound(page);
    await page
      .frameLocator("#item")
      .getByRole("button", { name: "Stop" })
      .click();
    await expect.poll(() => lockStates(page)).toEqual([true]);
    await page.evaluate(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    // Nothing is asked for: wait for the log line of the visibility change, and look.
    await expect(log(page)).toHaveValue(/page visible; the listen is/);
    expect(await lockStates(page)).toEqual([true]);
  });

  test("a refusal is logged by name, and the Keep screen on button asks again", async ({
    page,
  }) => {
    await page.addInitScript(fakeWakeLock);
    await page.addInitScript(() => {
      window.__refuseWakeLock = true;
    });
    await page.goto(address);
    await startSound(page);
    await expect(log(page)).toHaveValue(
      /R1 wake lock: refused \(NotAllowedError\)/,
    );
    expect(await lockStates(page)).toEqual([]);
    await expect(keepButton(page)).toHaveText("Keep screen on");

    await page.evaluate(() => {
      window.__refuseWakeLock = false;
    });
    await keepButton(page).click();
    await expect.poll(() => lockStates(page)).toEqual([false]);
    await expect(log(page)).toHaveValue(/R1 wake lock: taken \(the button\)/);
    await expect(keepButton(page)).toHaveText("Let the screen sleep");

    await keepButton(page).click();
    await expect.poll(() => lockStates(page)).toEqual([true]);
    await expect(log(page)).toHaveValue(
      /R1 wake lock: released \(the button\)/,
    );
  });

  test("a browser with no wake lock says so, and the sound still starts", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "wakeLock", {
        value: undefined,
        configurable: true,
      });
    });
    await page.goto(address);
    await expect(log(page)).toHaveValue(/R1 wake lock API: not supported/);
    await startSound(page);
    await expect(log(page)).toHaveValue(/R1 wake lock: not supported/);
    await keepButton(page).click();
    await expect(page.locator("#r-sound")).toHaveText(/^started after/);
  });
});

test.describe("what the phone keeps (R3)", () => {
  const log = (page: Page) => page.locator("#log");

  /** An init script that gives the page this `navigator.storage` (or none). */
  const withStorage = (page: Page, storage: "none" | "granting" | "refusing") =>
    page.addInitScript((kind) => {
      const value =
        kind === "none"
          ? undefined
          : {
              persist: () =>
                kind === "granting"
                  ? Promise.resolve(true)
                  : Promise.reject(new DOMException("no", "SecurityError")),
              persisted: () =>
                kind === "granting"
                  ? Promise.resolve(false)
                  : Promise.reject(new DOMException("no", "SecurityError")),
              estimate: () =>
                kind === "granting"
                  ? Promise.resolve({ usage: 6_400_000, quota: 64_000_000 })
                  : Promise.reject(
                      new DOMException("no", "QuotaExceededError"),
                    ),
            };
      Object.defineProperty(Navigator.prototype, "storage", {
        configurable: true,
        value,
      });
    }, storage);

  test("logs a line for each of R1 and R3 at the start, whatever the browser says", async ({
    page,
  }) => {
    await page.goto(address);
    await expect(page.locator("#item-state")).toContainText("Item saved");
    // Only that each line is there: headless browsers differ in what they answer.
    for (const line of [
      /R1 wake lock API: /,
      /R1 media session API: /,
      /R3 display: /,
      /R3 first seen: /,
      /R3 saved item: /,
      /R3 persist\(\): /,
      /R3 persisted\(\): /,
      /R3 estimate\(\): /,
    ]) {
      await expect(log(page)).toHaveValue(line);
    }
  });

  test("says Home Screen app when the page is opened from the Home Screen, and a browser tab when it is not", async ({
    page,
  }) => {
    await page.goto(address);
    await expect(log(page)).toHaveValue(/R3 display: Safari or browser tab/);

    const standalone = await page.context().newPage();
    await standalone.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "standalone", {
        configurable: true,
        value: true,
      });
    });
    await standalone.goto(address);
    await expect(standalone.locator("#log")).toHaveValue(
      /R3 display: Home Screen app/,
    );
  });

  test("keeps the first-seen mark: the next open says it is an earlier one, with the same time", async ({
    page,
  }) => {
    await page.goto(address);
    await expect(log(page)).toHaveValue(
      /R3 first seen: \S+ \(this open is the first\)/,
    );
    const first = /R3 first seen: (\S+) \(this open is the first\)/.exec(
      await log(page).inputValue(),
    )?.[1];
    expect(first).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    await page.reload();
    await expect(log(page)).toHaveValue(
      new RegExp(`R3 first seen: ${first ?? "none"} \\(an earlier open\\)`),
    );
  });

  test("says the date that the item was saved", async ({ page }) => {
    await page.goto(address);
    await expect(page.locator("#item-state")).toContainText("Item saved");
    const state = await page.locator("#item-state").textContent();
    const saved = /Item saved (\S+)/.exec(state ?? "")?.[1];
    expect(saved).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    await expect(log(page)).toHaveValue(
      new RegExp(`R3 saved item: ${saved ?? "none"}`),
    );
  });

  test("says none when no item is saved", async ({ page }) => {
    await page.route("**/spike/item.html", (route) =>
      route.fulfill({ status: 404, body: "not found" }),
    );
    await page.goto(address);
    await expect(log(page)).toHaveValue(/R3 saved item: none/);
  });

  test("says what the phone answers to persist, persisted and estimate", async ({
    page,
  }) => {
    await withStorage(page, "granting");
    await page.goto(address);
    await expect(log(page)).toHaveValue(/R3 persist\(\): granted/);
    await expect(log(page)).toHaveValue(/R3 persisted\(\): no/);
    await expect(log(page)).toHaveValue(
      /R3 estimate\(\): used 6\.4 MB of 64\.0 MB \(10%\)/,
    );
  });

  test("says not supported for each call that the browser has not got", async ({
    page,
  }) => {
    await withStorage(page, "none");
    await page.goto(address);
    for (const name of ["persist", "persisted", "estimate"]) {
      await expect(log(page)).toHaveValue(
        new RegExp(`R3 ${name}\\(\\): not supported`),
      );
    }
  });

  test("says the name of the error when the phone refuses", async ({
    page,
  }) => {
    await withStorage(page, "refusing");
    await page.goto(address);
    await expect(log(page)).toHaveValue(
      /R3 persist\(\): refused \(SecurityError\)/,
    );
    await expect(log(page)).toHaveValue(
      /R3 persisted\(\): refused \(SecurityError\)/,
    );
    await expect(log(page)).toHaveValue(
      /R3 estimate\(\): refused \(QuotaExceededError\)/,
    );
    // And the page works all the same.
    await expect(page.locator("#r-origin")).toHaveText("null");
  });

  test("the button asks again, and logs the answers again", async ({
    page,
  }) => {
    await withStorage(page, "granting");
    await page.goto(address);
    await expect(log(page)).toHaveValue(/R3 persist\(\): granted/);
    await page
      .getByRole("button", { name: "Ask the phone to keep storage" })
      .click();
    await expect(log(page)).toHaveValue(
      /R3 persist\(\): granted[\s\S]*R3 persist\(\): granted/,
    );
  });

  test("a browser that refuses localStorage says so, and the page still works", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        get() {
          throw new DOMException("denied", "SecurityError");
        },
      });
    });
    await page.goto(address);
    await expect(log(page)).toHaveValue(
      /R3 first seen: storage refused \(SecurityError\)/,
    );
    await expect(page.locator("#r-origin")).toHaveText("null");
  });
});
