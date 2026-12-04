import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeApi } from "./fake-api";
import { deckManifest } from "./items";

let fake: FakeApi;
beforeEach(async () => {
  fake = await FakeApi.start({ uploads: true });
});
afterEach(async () => {
  await fake.close();
});

/** The form that a publish of the deck would have given, set up by hand. */
function pendingDeck(): { url: string; fields: Record<string, string> } {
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

/** Posts a form, with these bytes as the file, before or after the fields. */
function upload(
  form: { url: string; fields: Record<string, string> },
  bytes: string,
  fileFirst = false,
): Promise<Response> {
  const data = new FormData();
  const file = new Blob([bytes], { type: "text/html" });
  if (fileFirst) {
    data.append("file", file, "deck.html");
  }
  for (const [name, value] of Object.entries(form.fields)) {
    data.append(name, value);
  }
  if (!fileFirst) {
    data.append("file", file, "deck.html");
  }
  return fetch(form.url, { method: "POST", body: data });
}

describe("the fake upload form", () => {
  it("listens on a port of its own on 127.0.0.1", () => {
    expect(fake.uploads.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/upload$/);
    expect(fake.uploads.url).not.toContain(new URL(fake.url).port);
  });

  it("takes the fields and then the file, answers 204 and notes the bytes", async () => {
    const form = pendingDeck();
    const answer = await upload(form, "<html>deck</html>");
    expect(answer.status).toBe(204);
    expect(fake.uploads.received).toHaveLength(1);
    expect(fake.uploads.received[0]?.fileIsLast).toBe(true);
    expect(fake.uploads.received[0]?.file?.bytes.toString()).toBe(
      "<html>deck</html>",
    );
    expect(fake.store.pending.get("java-observer-deck/1")?.uploadedBytes).toBe(
      17,
    );
  });

  it("keeps no socket for a next request, as the fake site does not", async () => {
    const answer = await upload(pendingDeck(), "<html>x</html>");
    expect(answer.headers.get("connection")).toBe("close");
  });

  it("records the headers, so that a test can see that no cookie or token came", async () => {
    await upload(pendingDeck(), "x");
    const headers = fake.uploads.received[0]?.headers ?? {};
    expect(headers["content-type"]).toMatch(/^multipart\/form-data/);
    expect(headers.cookie).toBeUndefined();
  });

  it("refuses a file that comes before the fields, with an XML error", async () => {
    const answer = await upload(pendingDeck(), "x", true);
    expect(answer.status).toBe(403);
    expect(await answer.text()).toContain("<Code>");
    expect(fake.store.pending.get("java-observer-deck/1")?.uploadedBytes).toBe(
      null,
    );
  });

  it("refuses a field that was changed, an empty file and a key that was not published", async () => {
    const form = pendingDeck();
    const changed = { ...form, fields: { ...form.fields, policy: "forged" } };
    expect((await upload(changed, "x")).status).toBe(403);
    expect((await upload(form, "")).status).toBe(403);
    const other = {
      ...form,
      fields: { ...form.fields, key: "items/other/1/deck.html" },
    };
    expect((await upload(other, "x")).status).toBe(403);
    expect(fake.store.pending.get("java-observer-deck/1")?.uploadedBytes).toBe(
      null,
    );
  });

  it("refuses a form for a quiz, which has no entry file", async () => {
    const form = pendingDeck();
    fake.store.pending.set("java-observer-deck/1", {
      manifest: deckManifest(),
      fields: null,
      uploadedBytes: null,
    });
    expect((await upload(form, "x")).status).toBe(403);
  });

  it("can be told to fail: a status and a code, or a fault", async () => {
    const form = pendingDeck();
    fake.uploads.fault = { status: 403, xmlError: "AccessDenied" };
    const refused = await upload(form, "x");
    expect(refused.status).toBe(403);
    expect(await refused.text()).toContain("AccessDenied");
    fake.uploads.fault = "reset";
    await expect(upload(form, "x")).rejects.toThrow();
  });

  it("is safe to stop when it was never started", async () => {
    const plain = await FakeApi.start();
    await plain.close();
    expect(plain.uploads.received).toEqual([]);
  });
});
