import { describe, expect, it } from "vitest";
import { StoreError } from "./store";
import { TriesError } from "./types";

describe("StoreError", () => {
  it("is an Error with its own name, so a store fault can be told from any other", () => {
    const error = new StoreError("the table did not answer");
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("StoreError");
    expect(error.message).toBe("the table did not answer");
  });

  it("keeps the fault that caused it", () => {
    const cause = new Error("connection refused");
    expect(new StoreError("down", { cause }).cause).toBe(cause);
  });

  it("is not a TriesError: the gate's store and the study store fail apart", () => {
    expect(new StoreError("down")).not.toBeInstanceOf(TriesError);
    expect(new TriesError("down")).not.toBeInstanceOf(StoreError);
  });
});
