/**
 * What a lab of the course "How a buy-side desk works" is made of. A lab is one page of steps;
 * each step asks a question while its tool is locked, then opens the tool. `lab-page.ts` writes
 * the page from it.
 */

/** A question of a lab: marked by the app, as on any item. */
export interface LabQuestion {
  readonly id: string;
  /** Says it all, because the app can show it without the page. */
  readonly stem: string;
  readonly options: readonly string[];
  readonly answer: number;
  readonly why: string;
}

export interface LabStep {
  readonly heading: string;
  /** Markup shown above the question. */
  readonly intro: string;
  /** The question as the page asks it, after the intro. */
  readonly prompt: string;
  readonly question: LabQuestion;
  /** The name of the tool that the step opens, one of those that the page writer knows. */
  readonly tool: string;
  /** Markup shown after the tool, once the question is answered. */
  readonly after: string;
}

export interface Lab {
  readonly id: string;
  readonly version: number;
  readonly title: string;
  readonly track: string;
  readonly minutes: number;
  /** The small line above each step's heading. */
  readonly eyebrow: string;
  readonly steps: readonly LabStep[];
}
