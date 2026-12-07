import type { Manifest } from "@joes-learning-app/schema";
import { CHECK_MAX } from "../session/plan";
import type { SessionState, Step } from "../session/types";

/** "1 question", "3 questions". */
function questions(n: number): string {
  return `${String(n)} ${n === 1 ? "question" : "questions"}`;
}

/**
 * The strip of Figure 1, drawn as a stepper from what a session has: the kind of the main step,
 * how many check questions it holds, and the step it is at (null: none yet, all to do). Each
 * step is a numbered dot on a line, with its name and what it holds under it (the minutes of
 * the main step when `minutes` is given). A check with no question has a dashed dot and says
 * "none"; a step that is done shows a tick. `warmups` is for a session saved before warm-ups
 * were taken out: with none, as in every new session, the strip has no warm-up step.
 */
export function Strip({
  kind,
  warmups = 0,
  checks,
  step,
  label,
  minutes,
}: {
  kind: Manifest["kind"];
  warmups?: number;
  checks: number;
  step: Step | null;
  label: string;
  minutes?: number | undefined;
}) {
  const steps = [
    ...(warmups > 0
      ? [
          {
            key: "warmup",
            label: "warm-up",
            main: false,
            skipped: false,
            detail: questions(warmups),
          },
        ]
      : []),
    {
      key: "main",
      label: kind,
      main: true,
      skipped: false,
      detail: minutes === undefined ? "" : `${String(minutes)} min`,
    },
    {
      key: "check",
      label: "check",
      main: false,
      skipped: checks === 0,
      detail: checks === 0 ? "none" : questions(checks),
    },
  ] as const;
  const here =
    step === null
      ? -1
      : step === "done"
        ? steps.length
        : steps.findIndex((entry) => entry.key === step);
  return (
    <ol className="strip" aria-label={label}>
      {steps.map((entry, i) => {
        const status = entry.skipped
          ? "skipped"
          : i < here
            ? "done"
            : i === here
              ? "now"
              : "todo";
        const classes = ["strip__step"];
        if (entry.main) classes.push("strip__step--main");
        if (status === "now") classes.push("strip__step--now");
        if (status === "skipped") classes.push("strip__step--skipped");
        return (
          <li
            key={entry.key}
            className={classes.join(" ")}
            aria-current={status === "now" ? "step" : undefined}
            data-step={entry.key}
            data-status={status}
          >
            <span className="strip__dot" aria-hidden="true">
              {status === "done" ? "✓" : String(i + 1)}
            </span>
            <span className="strip__label">
              {entry.label}
              {status === "done" && <span className="sr-only"> ✓</span>}
            </span>
            {entry.detail !== "" && (
              <span className="strip__detail">{entry.detail}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** The strip of a session in progress: it keeps its output and its label. */
export function StepStrip({ state }: { state: SessionState }) {
  const { manifest } = state;
  const checks =
    manifest.kind === "quiz"
      ? 0
      : Math.min(CHECK_MAX, manifest.questions?.length ?? 0);
  return (
    <Strip
      kind={manifest.kind}
      warmups={state.warmup.length}
      checks={checks}
      step={state.step}
      label="Steps of this session"
    />
  );
}
