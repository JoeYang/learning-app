import type { SessionState, Step } from "../session/types";

const ORDER: readonly Step[] = ["warmup", "main", "check", "done"];

/**
 * The strip of Figure 1: warm-up, the main step, check. It is the same on every screen, so that
 * the person always knows how far through the session they are. A step that this session does
 * not have (no warm-up, or a quiz, which has no check) is dashed.
 */
export function StepStrip({ state }: { state: SessionState }) {
  const { manifest } = state;
  const hasCheck =
    manifest.kind !== "quiz" && (manifest.questions?.length ?? 0) > 0;
  const steps = [
    {
      key: "warmup",
      label: "warm-up",
      main: false,
      skipped: state.warmup.length === 0,
    },
    { key: "main", label: manifest.kind, main: true, skipped: false },
    { key: "check", label: "check", main: false, skipped: !hasCheck },
  ] as const;
  const here = ORDER.indexOf(state.step);
  return (
    <ol className="strip" aria-label="Steps of this session">
      {steps.map((step, i) => {
        const status = step.skipped
          ? "skipped"
          : i < here
            ? "done"
            : i === here
              ? "now"
              : "todo";
        const classes = ["strip__step"];
        if (step.main) classes.push("strip__step--main");
        if (status === "now") classes.push("strip__step--now");
        if (status === "skipped") classes.push("strip__step--skipped");
        return (
          <li
            key={step.key}
            className={classes.join(" ")}
            aria-current={status === "now" ? "step" : undefined}
            data-step={step.key}
            data-status={status}
          >
            {step.label}
            {status === "done" ? " ✓" : ""}
            {status === "skipped" ? " (none)" : ""}
          </li>
        );
      })}
    </ol>
  );
}
