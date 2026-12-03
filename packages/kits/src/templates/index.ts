import { ITEM_KINDS, type ItemKind } from "@joes-learning-app/schema";
import type { ItemFiles } from "./common";
import { deckTemplate } from "./deck";
import { htmlTemplate } from "./html";
import { listenTemplate } from "./listen";
import { quizTemplate } from "./quiz";

export type { ItemFiles } from "./common";

const TEMPLATES: Record<ItemKind, (id: string) => ItemFiles> = {
  deck: deckTemplate,
  quiz: quizTemplate,
  listen: listenTemplate,
  html: htmlTemplate,
};

/**
 * The files of a new item of this kind, with this id: `manifest.json`, and the entry for every
 * kind except a quiz. The folder passes `check-item` as it is. The id is not checked here: the
 * caller checks it with the schema. A kind that does not exist is an error that names the kinds.
 */
export function templateFiles(kind: string, id: string): ItemFiles {
  if (!Object.hasOwn(TEMPLATES, kind)) {
    throw new Error(
      `unknown kind ${JSON.stringify(kind)}. The kinds are ${ITEM_KINDS.join(", ")}.`,
    );
  }
  return TEMPLATES[kind as ItemKind](id);
}
