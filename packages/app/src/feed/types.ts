/** The shapes the fallback rules read. They hold plain data only, so the rules stay easy to rewrite. */

/** An item that is live (published and not retired). */
export interface LiveItem {
  readonly id: string;
  readonly track: string;
  /** An ISO time: when the live version went live. */
  readonly publishedAt: string;
}

/** One finished session. An item finished twice appears twice. */
export interface DoneItem {
  readonly item: string;
  readonly track: string;
  /** An ISO time. */
  readonly finishedAt: string;
}

/** One answer given in the past. A skip has `correct` false. */
export interface PastAnswer {
  readonly item: string;
  readonly q: string;
  readonly correct: boolean;
  /** An ISO time. */
  readonly at: string;
}

/** A question of an item. */
export interface QuestionRef {
  readonly item: string;
  readonly q: string;
}

/** What `fallbackWarmups` reads. */
export interface WarmupInput {
  /** Every question that may be asked, in the order that breaks ties. */
  readonly questions: readonly QuestionRef[];
  readonly done: readonly DoneItem[];
  /** Oldest first. */
  readonly answers: readonly PastAnswer[];
  /** Today's main item: no warm-up comes from it. */
  readonly mainItem: string;
  /** The most warm-ups to return. Default 3. */
  readonly max?: number;
}
