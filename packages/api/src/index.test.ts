import { describe, expect, it } from "vitest";
import {
  DynamoStore,
  StoreError,
  contentTypeOf,
  createRoutes,
  hashPasscode,
  maxBody,
  packageName,
  passcodeLength,
  readRequest,
  respond,
  statuses,
} from "./index";

describe("@joes-learning-app/api", () => {
  it("names itself", () => {
    expect(packageName).toBe("@joes-learning-app/api");
  });

  it("exports what other parts need: the gate, the passcode hash and the list of statuses", () => {
    expect(typeof respond).toBe("function");
    expect(typeof hashPasscode).toBe("function");
    expect(passcodeLength).toEqual({ shortest: 6, longest: 200 });
    expect(statuses).not.toContain(403);
  });

  it("exports what the owner routes will need: the study routes, the store and its error", () => {
    expect(typeof createRoutes).toBe("function");
    expect(typeof DynamoStore).toBe("function");
    expect(new StoreError("down")).toBeInstanceOf(Error);
  });

  it("exports what a local stand-in for the site needs: the request reader and the content types of entry files", () => {
    expect(typeof readRequest).toBe("function");
    expect(maxBody).toBe(64 * 1024);
    expect(contentTypeOf("index.html")).toBe("text/html; charset=utf-8");
    expect(contentTypeOf("notes.txt")).toBeUndefined();
  });
});
