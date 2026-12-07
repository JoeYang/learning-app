export const packageName = "@joes-learning-app/mcp";

export { resolveItemFolder } from "./item-folder";
export { readRegularFile } from "./safe-read";
export type { ReadOptions } from "./safe-read";
export {
  ERROR_KINDS,
  HOOK_TIMEOUT_MS,
  REQUEST_TIMEOUT_MS,
  SYNC_OVERLAP_MS,
  StudyError,
  UPLOAD_TIMEOUT_MS,
} from "./types";
export type {
  AnswerDetail,
  ErrorKind,
  OwnerClient,
  Paths,
  Session,
  ToolOutcome,
} from "./types";
