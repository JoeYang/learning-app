import type { Manifest } from "@joes-learning-app/schema";
import { CHECK_MAX } from "../session/plan";
import type { SessionState, Step } from "../session/types";

const ORDER: readonly Step[] = ["warmup", "main", "check", "done"];

/**
 * The strip of Figure 1, drawn from what a session has: the kind of the main step, how many
 * warm-up and check questions it holds, and the step it is at (null: none yet, all to do).
 * A step with no question is dashed.
 */
export function Strip({
  kind,
  warmups,
  checks,
  step,
  label,
}: {
  kind: Manifest["kind"];
  warmups: number;
  checks: number;
  step: Step | null;
  label: string;
}) {
  const steps = [
    {
      key: "warmup",
      label: "warm-up",
      main: false,
      skipped: warmups === 0,
    },
    { key: "main", label: kind, main: true, skipped: false },
    { key: "check", label: "check", main: false, skipped: checks === 0 },
  ] as const;
  const here = step === null ? -1 : ORDER.indexOf(step);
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
            {entry.label}
            {status === "done" ? " ✓" : ""}
            {status === "skipped" ? " (none)" : ""}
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
