import { SPEECH_MAX_CHARS, manifestSchema } from "@joes-learning-app/schema";
import { asRecord, list, text } from "../lenient";
import { narrationProblems, voiceProblems } from "../narration/rules";
import { questionProblems, type QuestionEntry } from "../questions";
import type { BuildProblem, ListenSource } from "../types";
import { listenManifest } from "./manifest";

/**
 * Every problem of a listen, each naming its chapter or question, before anything is spoken:
 * at least one chapter, each with a title and a text that a voice can read (no blank text, no
 * symbol that is read badly, no single word over the cap of the route), the questions by the
 * rules that a deck's questions follow, the voice, and what the manifest would say (the id,
 * the title, the size of a chapter's title or a question's text).
 */
export function validateListen(source: ListenSource): BuildProblem[] {
  const out: BuildProblem[] = [
    ...voiceProblems(source.voice, "listen", source.engine),
  ];
  const chapters = list(source.chapters).map(asRecord);
  if (chapters.length === 0) {
    out.push({
      where: "listen",
      message:
        "the listen has no chapters. Give it at least one, with a title and a text.",
    });
  }
  chapters.forEach((chapter, index) => {
    const where = `chapter ${String(index + 1)}`;
    if (text(chapter.title).trim() === "") {
      out.push({ where, message: "the chapter has no title." });
    }
    const said = text(chapter.text);
    out.push(...narrationProblems(said, where, "text", { capped: false }));
    const word = said.split(/\s+/).find((w) => w.length > SPEECH_MAX_CHARS);
    if (word !== undefined) {
      out.push({
        where,
        message: `a word of ${String(word.length)} characters is longer than the ${String(SPEECH_MAX_CHARS)} that the voice takes, and it cannot be cut. Check the text.`,
      });
    }
  });
  const entries: QuestionEntry[] = list(source.questions)
    .map(asRecord)
    .map((q, i) => ({
      where: `question ${String(i + 1)}`,
      question: {
        id: text(q.id),
        text: text(q.prompt),
        options: list(q.options).map(text),
        answer: q.answer as number,
        why: text(q.why),
      },
    }));
  out.push(...questionProblems(entries, { markup: false }));
  out.push(...manifestProblems(source, chapters.length));
  return out;
}

/** What the schema says of the manifest that this listen would make, apart from what the other rules say. */
function manifestProblems(
  source: ListenSource,
  chapterCount: number,
): BuildProblem[] {
  const draft = manifestSchema.safeParse(
    listenManifest(
      source,
      1,
      Array.from({ length: chapterCount }, (_, i) => i),
    ),
  );
  if (draft.success) return [];
  const out: BuildProblem[] = [];
  for (const issue of draft.error.issues) {
    const [top, index, field] = issue.path;
    const place = typeof index === "number" ? String(index + 1) : "";
    if (top === "chapters" && index === undefined) {
      if (issue.code === "too_big") {
        out.push({
          where: "listen",
          message: `a listen has too many chapters (${issue.message}).`,
        });
      }
    } else if (top === "chapters") {
      if (issue.code === "too_big") {
        out.push({
          where: `chapter ${place}`,
          message: `the title is too long (${issue.message}).`,
        });
      }
    } else if (top === "questions") {
      if (issue.code === "too_big") {
        out.push({
          where: index === undefined ? "listen" : `question ${place}`,
          message:
            index === undefined
              ? `a listen has too many questions (${issue.message}).`
              : `the ${String(field)} is too long (${issue.message}).`,
        });
      }
    } else if (top !== "entry" && top !== "kind" && top !== "minutes") {
      out.push({
        where: "listen",
        message: `${issue.path.join(".") || "the listen"}: ${issue.message}.`,
      });
    }
  }
  return out;
}
