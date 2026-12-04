import {
  mkdir,
  mkdtemp,
  open,
  realpath,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ITEM_MAX_BYTES } from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeApi } from "./testing/fake-api";
import { failureOf } from "./testing/harness";
import { deckManifest } from "./testing/items";
import { uploadEntry } from "./upload";

let fake: FakeApi;
let folder: string;
let outside: string;
beforeEach(async () => {
  fake = await FakeApi.start({ uploads: true });
  folder = await realpath(await mkdtemp(join(tmpdir(), "study-upload-")));
  outside = await realpath(await mkdtemp(join(tmpdir(), "study-outside-")));
  await writeFile(join(folder, "deck.html"), "<html>the deck</html>");
});
afterEach(async () => {
  await fake.close();
  await rm(folder, { recursive: true, force: true });
  await rm(outside, { recursive: true, force: true });
});

/** The form that a publish of the deck gave, set up in the fake's store. */
function form(): { url: string; fields: Record<string, string> } {
  const fields = {
    key: "items/java-observer-deck/1/deck.html",
    "Content-Type": "text/html; charset=utf-8",
    policy: "policy-text",
    "x-amz-signature": "signature-text",
  };
  fake.store.pending.set("java-observer-deck/1", {
    manifest: deckManifest(),
    fields,
    uploadedBytes: null,
  });
  return { url: fake.uploads.url, fields };
}

const upload = (
  given = form(),
  entry = "deck.html",
  options: { timeoutMs?: number } = {},
) => uploadEntry({ form: given, folder, entry, ...options });

describe("uploadEntry", () => {
  it("posts the fields and then the file, and answers the size", async () => {
    expect(await upload()).toBe(21);
    const sent = fake.uploads.received[0];
    expect(sent?.fileIsLast).toBe(true);
    expect(sent?.fields.map(([name]) => name)).toEqual([
      "key",
      "Content-Type",
      "policy",
      "x-amz-signature",
    ]);
    expect(sent?.file?.bytes.toString()).toBe("<html>the deck</html>");
    expect(sent?.file?.name).toBe("deck.html");
    expect(fake.store.pending.get("java-observer-deck/1")?.uploadedBytes).toBe(
      21,
    );
  });

  it("sends the bytes of a file exactly, whatever they are", async () => {
    const bytes = Buffer.from([0, 1, 2, 255, 254, 13, 10, 45, 45]);
    await writeFile(join(folder, "deck.html"), bytes);
    await upload();
    expect(fake.uploads.received[0]?.file?.bytes.equals(bytes)).toBe(true);
  });

  it("sends no cookie, no token and no origin: nothing of the login", async () => {
    await upload();
    const headers = fake.uploads.received[0]?.headers ?? {};
    expect(Object.keys(headers).sort()).not.toContain("cookie");
    expect(Object.keys(headers).sort()).not.toContain("x-owner-token");
    expect(headers.authorization).toBeUndefined();
    expect(headers.origin).toBeUndefined();
    const text = JSON.stringify(fake.uploads.received[0]?.fields);
    expect(text).not.toContain(fake.token);
  });

  describe("the address of the form", () => {
    it.each([
      "http://bucket.example.com/upload",
      "ftp://bucket.example.com/",
      "not a url",
      "",
      "https://user:pass@bucket.example.com/",
    ])("is refused when it is %j, and nothing is sent", async (url) => {
      const send = vi.fn();
      const error = await failureOf(
        uploadEntry({
          form: { url, fields: { key: "k" } },
          folder,
          entry: "deck.html",
          fetch: send,
        }),
      );
      expect(error.kind).toBe("unexpected");
      expect(error.message).toContain("https");
      expect(error.message).not.toContain("pass@");
      expect(send).not.toHaveBeenCalled();
    });

    it("may be https anywhere, or http on this machine", async () => {
      const send = vi.fn(() =>
        Promise.resolve(new Response(null, { status: 204 })),
      );
      await uploadEntry({
        form: { url: "https://bucket.s3.example.com/", fields: { key: "k" } },
        folder,
        entry: "deck.html",
        fetch: send,
      });
      expect(send).toHaveBeenCalledOnce();
      const [target, init] = send.mock.calls[0] as unknown as [
        URL,
        RequestInit,
      ];
      expect(String(target)).toBe("https://bucket.s3.example.com/");
      expect(init.redirect).toBe("manual");
      expect(init.headers).toBeUndefined();
    });
  });

  describe("the entry file", () => {
    it("is not found when it is missing", async () => {
      await rm(join(folder, "deck.html"));
      const error = await failureOf(upload());
      expect(error.kind).toBe("not-found");
      expect(error.message).toContain("deck.html");
      expect(fake.uploads.received).toEqual([]);
    });

    it("is refused when it is empty, a folder, or too big, before it is read", async () => {
      await writeFile(join(folder, "deck.html"), "");
      expect((await failureOf(upload())).kind).toBe("rejected");
      await rm(join(folder, "deck.html"));
      await mkdir(join(folder, "deck.html"));
      expect((await failureOf(upload())).kind).toBe("rejected");
      await rm(join(folder, "deck.html"), { recursive: true });
      const handle = await open(join(folder, "deck.html"), "w");
      await handle.truncate(ITEM_MAX_BYTES + 1);
      await handle.close();
      const error = await failureOf(upload());
      expect(error.kind).toBe("rejected");
      expect(error.message).toContain("25 MiB");
      expect(fake.uploads.received).toEqual([]);
    });

    it("is refused when it is a link that leads out of the folder", async () => {
      await writeFile(join(outside, "secret.html"), "secret");
      await rm(join(folder, "deck.html"));
      await symlink(join(outside, "secret.html"), join(folder, "deck.html"));
      const error = await failureOf(upload());
      expect(error.kind).toBe("rejected");
      expect(error.message).toContain("leaves the folder");
      expect(fake.uploads.received).toEqual([]);
    });

    it.each(["../deck.html", "sub/deck.html", "/etc/passwd", "", "..", "."])(
      "is refused when its name is %j: it must be a bare file name",
      async (entry) => {
        const error = await failureOf(upload(form(), entry));
        expect(error.kind).toBe("rejected");
        expect(fake.uploads.received).toEqual([]);
      },
    );
  });

  describe("when S3 or the connection fails", () => {
    it("says the code of an XML refusal, and that the form may have run out", async () => {
      fake.uploads.fault = { status: 403, xmlError: "AccessDenied" };
      const error = await failureOf(upload());
      expect(error.kind).toBe("rejected");
      expect(error.message).toContain("403");
      expect(error.message).toContain("AccessDenied");
      expect(error.message).toContain("10 minutes");
    });

    it("never repeats a field of the form, the policy or the address", async () => {
      fake.uploads.fault = { status: 400, xmlError: "EntityTooLarge" };
      const error = await failureOf(upload());
      for (const secret of [
        "policy-text",
        "signature-text",
        fake.uploads.url,
      ]) {
        expect(error.message).not.toContain(secret);
      }
    });

    it("is unavailable for a 5xx", async () => {
      fake.uploads.fault = { status: 503, xmlError: "SlowDown" };
      expect((await failureOf(upload())).kind).toBe("unavailable");
    });

    it("is unavailable when the form is down, reset or never answers", async () => {
      fake.uploads.fault = "reset";
      expect((await failureOf(upload())).kind).toBe("unavailable");
      fake.uploads.fault = "hang";
      const slow = await failureOf(
        upload(form(), "deck.html", { timeoutMs: 150 }),
      );
      expect(slow.kind).toBe("unavailable");
      expect(slow.message).toContain("did not answer");
      fake.uploads.fault = undefined;
      await fake.uploads.stop();
      expect((await failureOf(upload())).kind).toBe("unavailable");
    });

    it("does not follow a redirect", async () => {
      fake.uploads.fault = {
        status: 307,
        body: "",
        headers: { location: `${fake.url}/api/owner/echo` },
      };
      const error = await failureOf(upload());
      expect(error.kind).toBe("unexpected");
      expect(fake.requests).toEqual([]);
    });
  });
});
