/** What `readPasscode` needs of stdin: a stream, and on a terminal the switch for raw mode. */
export interface InputStream extends NodeJS.ReadableStream {
  isTTY?: boolean;
  setRawMode?: (mode: boolean) => unknown;
  setEncoding(encoding: BufferEncoding): this;
}

/** Where the prompt is written: stderr, so that the passcode prompt never mixes with an output. */
export interface Prompt {
  write(text: string): unknown;
}

/** A passcode has at most 200 characters; more than this is not one. */
const MOST_CHARS = 1000;

const CTRL_C = "\u0003";
const CTRL_D = "\u0004";
const ESCAPE = "\u001b";

/**
 * Reads the passcode from stdin, and from nowhere else: not from the arguments, which a shell
 * keeps and `ps` shows, and not from the environment, which a child process inherits. On a
 * terminal it prompts and reads the keys with no echo until Enter (Backspace works, an escape
 * sequence is ignored, Ctrl-C stops). On a pipe it reads the first line. It resolves with a
 * line feed or a carriage return dropped, and with an empty text when there is nothing.
 */
export function readPasscode(
  input: InputStream,
  prompt: Prompt,
): Promise<string> {
  const terminal = input.isTTY === true && input.setRawMode !== undefined;
  return new Promise((resolve, reject) => {
    let text: string[] = [];
    let escape: "none" | "start" | "csi" = "none";
    input.setEncoding("utf8");
    if (terminal) {
      prompt.write("Passcode: ");
      input.setRawMode?.(true);
    }

    const finish = (done: () => void): void => {
      input.removeListener("data", onData);
      input.removeListener("end", onEnd);
      input.removeListener("error", onError);
      input.pause();
      if (terminal) {
        input.setRawMode?.(false);
        prompt.write("\n");
      }
      done();
    };
    const onEnd = (): void => {
      finish(() => {
        resolve(text.join("").replace(/\r$/, ""));
      });
    };
    const onError = (error: Error): void => {
      finish(() => {
        reject(error);
      });
    };
    const onData = (chunk: string | Buffer): void => {
      for (const char of String(chunk)) {
        if (!terminal) {
          if (char === "\n") {
            onEnd();
            return;
          }
          text.push(char);
          continue;
        }
        if (escape === "start") {
          escape = char === "[" ? "csi" : "none";
          continue;
        }
        if (escape === "csi") {
          escape = char >= "@" && char <= "~" ? "none" : "csi";
          continue;
        }
        if (char === "\r" || char === "\n" || char === CTRL_D) {
          onEnd();
          return;
        }
        if (char === CTRL_C) {
          finish(() => {
            reject(new Error("cancelled"));
          });
          return;
        }
        if (char === ESCAPE) {
          escape = "start";
        } else if (char === "\u007f" || char === "\b") {
          text = text.slice(0, -1);
        } else if (char >= " ") {
          text.push(char);
        }
      }
      if (text.length > MOST_CHARS) {
        finish(() => {
          reject(new Error("the passcode is too long"));
        });
      }
    };
    input.on("data", onData);
    input.on("end", onEnd);
    input.on("error", onError);
  });
}
