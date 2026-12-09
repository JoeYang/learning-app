import { SCREENS } from "@joes-learning-app/schema";
import type { BuildProblem, DeckLook } from "../types";

/** The looks of a deck: the screens of a topic. */
export const DECK_LOOKS: readonly DeckLook[] = SCREENS;

/**
 * What is wrong with a look, or nothing. A deck with no look (`undefined`) is fine: it is built
 * as it always was. Any other value must be the name of a look, written exactly: a look is part
 * of the name of the style file that is read for it, so nothing else may get that far.
 */
export function lookProblem(look: unknown): BuildProblem | undefined {
  if (look === undefined) return undefined;
  if (
    typeof look === "string" &&
    (DECK_LOOKS as readonly string[]).includes(look)
  ) {
    return undefined;
  }
  const shown =
    typeof look === "string"
      ? JSON.stringify(look)
      : "(a value that is not text)";
  return {
    where: "deck",
    message: `the look ${shown} is not one of ${DECK_LOOKS.join(", ")}. A deck takes the look of the screen of the topic that lists it. Leave the look out for a deck that no topic lists.`,
  };
}
