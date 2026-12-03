/** The files of an item folder: the file name, and what is in it. */
export type ItemFiles = Record<string, string | Buffer>;

/** The questions that the templates ask. The deck and the quiz use the same text. */
export const SAMPLE_QUESTIONS = [
  {
    id: "q-1",
    prompt: "Who is told when the subject changes?",
    options: ["The observers", "The subject", "Nobody"],
    answer: 0,
    why: "The subject keeps a list of observers and tells each one when it changes.",
  },
  {
    id: "q-2",
    prompt: "What does an observer do when it is told?",
    options: [
      "It asks the subject for the new state",
      "It deletes the subject",
    ],
    answer: 0,
    why: "The observer reads the new state from the subject, or from the message it was sent.",
  },
] as const;

/** `try-deck` becomes `Try deck`. The author changes it. */
export function titleFromId(id: string): string {
  const words = id.replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The text of `manifest.json` for a template: the common fields, then the fields of the kind. */
export function manifestText(
  id: string,
  fields: Record<string, unknown>,
): string {
  const manifest = {
    id,
    version: 1,
    title: titleFromId(id),
    track: "My track",
    minutes: 5,
    ...fields,
  };
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

/** Text that is safe in an HTML text or in a quoted attribute. */
export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
