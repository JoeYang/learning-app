export const packageName = "@joes-learning-app/kits";

export { bridgeClientScript } from "./bridge-client";
export { checkItem } from "./check/check-item";
export { checkTopic } from "./check/check-topic";
export type { TopicCheckOptions } from "./check/check-topic";
export { SCREEN_MINUTES } from "./check/screen-limit";
export type {
  CheckName,
  CheckOptions,
  CheckProblem,
  CheckResult,
} from "./check/types";
export type {
  BuildOptions,
  BuildProblem,
  BuildResult,
  ChapterSource,
  CheckQuestionSource,
  ChoiceLayout,
  ContentSlideSource,
  DeckLook,
  DeckSource,
  ItemSource,
  ListenSource,
  QuestionSlideSource,
  QuestionSource,
  SlideSource,
  Speaker,
  SpeechEngine,
  TitleSlideSource,
} from "./types";
export { EDGE_TTS_VOICES } from "./types";
export { buildItem, sourceKind } from "./builder/build-item";
export {
  cols,
  code,
  env,
  figure,
  hl,
  questionSlide,
  slide,
  steps,
  table,
  titleSlide,
  visibleText,
} from "./deck/markup";
export { SnippetError, listSnippets, snippet } from "./deck/snippet";
export type { Snippet } from "./deck/snippet";
export { validateDeck } from "./deck/validate";
export { BuildError, WriteError } from "./errors";
export { validateListen } from "./listen/validate";
export { NarrationError } from "./narration/narrate";
export { fromEnv } from "./owner/env";
export { ownerClient, ownerSpeaker } from "./owner/client";
export { OwnerError } from "./owner/errors";
