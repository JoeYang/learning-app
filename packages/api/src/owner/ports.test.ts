import { describe, expect, it } from "vitest";
import { StoreError } from "../store";
import {
  SpeechError,
  UPLOAD_EXPIRES_SECONDS,
  UploadError,
  contentTypeOf,
} from "./ports";

describe("UploadError and SpeechError", () => {
  it("are Errors with their own names, so a fault of S3 or Polly can be told from any other", () => {
    const upload = new UploadError("S3 did not answer");
    const speech = new SpeechError("Polly did not answer");
    expect(upload).toBeInstanceOf(Error);
    expect(upload.name).toBe("UploadError");
    expect(speech).toBeInstanceOf(Error);
    expect(speech.name).toBe("SpeechError");
  });

  it("keep the fault that caused them", () => {
    const cause = new Error("connection refused");
    expect(new UploadError("down", { cause }).cause).toBe(cause);
    expect(new SpeechError("down", { cause }).cause).toBe(cause);
  });

  it("are not the study store's fault, nor each other's", () => {
    expect(new UploadError("down")).not.toBeInstanceOf(StoreError);
    expect(new StoreError("down")).not.toBeInstanceOf(UploadError);
    expect(new UploadError("down")).not.toBeInstanceOf(SpeechError);
  });
});

describe("contentTypeOf", () => {
  it.each([
    ["index.html", "text/html; charset=utf-8"],
    ["talk.mp3", "audio/mpeg"],
    ["talk.m4a", "audio/mp4"],
    ["INDEX.HTML", "text/html; charset=utf-8"],
  ])("gives %s the type %s", (file, type) => {
    expect(contentTypeOf(file)).toBe(type);
  });

  it.each(["manifest.json", "script.js", "noextension", "a.html.exe", ""])(
    "gives %j no type: it is not an entry file",
    (file) => {
      expect(contentTypeOf(file)).toBeUndefined();
    },
  );
});

describe("UPLOAD_EXPIRES_SECONDS", () => {
  it("is 10 minutes", () => {
    expect(UPLOAD_EXPIRES_SECONDS).toBe(600);
  });
});
