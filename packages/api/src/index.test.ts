import { describe, expect, it } from "vitest";
import {
  DynamoStore,
  StoreError,
  createRoutes,
  hashPasscode,
  packageName,
  passcodeLength,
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
});
