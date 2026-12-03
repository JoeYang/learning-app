import { ITEM_KINDS, type ItemKind } from "@joes-learning-app/schema";
import type { ItemFiles } from "./common";
import { htmlTemplate } from "./html";
import { listenTemplate } from "./listen";
import { quizTemplate } from "./quiz";

export type { ItemFiles } from "./common";

const TEMPLATES: Partial<Record<ItemKind, (id: string) => ItemFiles>> = {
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
  const make = Object.hasOwn(TEMPLATES, kind)
    ? TEMPLATES[kind as ItemKind]
    : undefined;
  if (make === undefined) {
    throw new Error(
      `unknown kind ${JSON.stringify(kind)}. The kinds are ${ITEM_KINDS.join(", ")}.`,
    );
  }
  return make(id);
}
