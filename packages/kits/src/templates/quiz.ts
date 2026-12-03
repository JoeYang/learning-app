import { SAMPLE_QUESTIONS, manifestText, type ItemFiles } from "./common";

/** A quiz is a manifest with questions and no entry: the app asks the questions itself. */
export function quizTemplate(id: string): ItemFiles {
  return {
    "manifest.json": manifestText(id, {
      kind: "quiz",
      questions: SAMPLE_QUESTIONS,
    }),
  };
}
