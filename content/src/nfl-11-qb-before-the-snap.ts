import {
  env,
  figure,
  hl,
  questionSlide,
  steps,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import {
  ENGINE,
  TRACK,
  VOICE,
  example,
  heading,
  principle,
  rule,
} from "./nfl/common";
import { lookFormation } from "./nfl/diagrams";
import {
  ALIGNMENTS,
  defenseDiagram,
  leveragePanels,
  type Callout,
  type PathSpec,
} from "./nfl/defense-plays";

/**
 * Session 11 of the NFL course: the quarterback before the snap. Principle: before the snap the
 * quarterback narrows the play to one or two answers, so after it he only has to confirm. Rules:
 * the order of the read (the front and the Mike, the safeties, the box count, the leverage on each
 * receiver), leverage, run-pass checks and the kill call, motion as a question, and the play clock.
 * Cases: Mac Jones's start on 29 November (only what the research says), a drawn check from a pass
 * to a run against a light box, and one thing to watch for. The concepts are common football
 * knowledge; the 2026 facts are from a research note of 18 December 2026. This course has no fact
 * ledger, as the person chose.
 */

const SHOTGUN = lookFormation({ backfield: "shotgun", set: "2x2" });

/** The four things he reads, in order, numbered on a drawing next to what they point at. */
const ORDER: Callout[] = [
  { n: 1, x: 180, dy: -73, note: "the front and the middle linebacker" },
  { n: 2, x: 148, dy: -84, note: "the safeties, one deep or two" },
  { n: 3, x: 262, dy: -50, note: "the box" },
  { n: 4, x: 306, dy: -44, note: "the leverage of a defender on his receiver" },
];

/** A run into the A gap, between the center and the right guard, past the linebackers. */
const RUN: PathSpec = {
  kind: "route",
  who: "RB",
  via: [
    [216, 66],
    [193, 12],
    [194, -70],
  ],
  note: "the back runs through the gap between the center and the right guard",
};

const deck: DeckSource = {
  id: "nfl-11-qb-before-the-snap",
  version: 1,
  title: "The quarterback before the snap",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 11 of 16. Before the snap the quarterback narrows the play to one or two answers, so after it he only has to confirm: the order of the read, leverage, checks, the kill call and the clock. The drawn looks are examples, not real plays. The 49ers facts are as of 18 December 2026.",
      "Welcome to session eleven of sixteen, on the quarterback before the snap. The last two sessions looked at the defense. Now we sit in the quarterback's place and read it. We cover the order of the read, leverage, checks and the kill call, and the clock. The drawn looks are examples, not real plays. The Forty-Niners facts are as of the eighteenth of December, twenty twenty-six. First the principle, then the rules, then the cases. Five questions close the session.",
    ),

    principle(
      "A few seconds",
      `<p>Once the ball is snapped, a quarterback has only a few seconds.</p>` +
        `<p>He cannot study the defense then. So he reads it before the snap, where there is time.</p>` +
        `<p>Each thing he sees rules out some plays.</p>`,
      "Once the ball is snapped, a quarterback has only a few seconds before the rush arrives. He cannot study the defense then. So he does the studying before the snap, when the defense is standing still in front of him. Each thing he sees rules out some plays. The front, the safeties, the number of defenders near the line: every one of them closes a door. By the time the center touches the ball, there should be only a door or two left.",
    ),
    principle(
      "Confirm, not discover",
      `<p>The goal of the read before the snap is a short list.</p>` +
        `<p>After the snap he looks for one thing: does the defense do what he expected?</p>` +
        `<p>${hl("Before the snap the quarterback narrows the play to one or two answers, so after it he only has to confirm.")}</p>`,
      "The goal of the read before the snap is a short list, one or two answers. After the snap he is no longer discovering what the defense is doing. He is checking one thing: did it do what I expected? If yes, he throws to the answer he picked. If not, he moves to the other one. Here is the principle. Before the snap the quarterback narrows the play to one or two answers, so after it he only has to confirm.",
    ),

    rule(
      "The order of the read",
      figure(
        defenseDiagram({
          offense: SHOTGUN,
          defense: ALIGNMENTS.base,
          box: true,
          callouts: ORDER,
        }),
        1,
        "Four things, in order.",
      ) +
        steps([
          "The front and the Mike, the middle linebacker",
          "The safeties: one deep or two",
          "The box count",
          "The leverage on each receiver",
        ]),
      "Quarterbacks read in an order, and the order is the picture. First, the front and the Mike, the middle linebacker, whom session eight introduced. That shows where the pressure and the run defenders are. Second, the safeties: one deep or two, which narrows the coverage. Third, the box count: more blockers than box defenders favors the run, as in session nine. Fourth, the leverage of each defender on his receiver, which tells him which route has room. Four looks, in that order, in a few seconds.",
    ),
    rule(
      "Leverage",
      figure(leveragePanels(), 2, "Inside, head up, outside.") +
        `<p><b>Leverage</b>: where a defender stands on his receiver, inside or outside.</p>` +
        `<p>The receiver has room on the other side: against outside leverage, a throw inside; against inside leverage, a throw outside.</p>`,
      "Leverage is where a defender stands in relation to his receiver. Inside leverage means the defender is on the receiver's inside shoulder, toward the middle of the field. So the receiver's room is to the outside, toward the sideline. Outside leverage is the reverse: the defender is on the outside shoulder, so the receiver has room inside. Head up leaves room either way. A quarterback reads it receiver by receiver, because it tells him which route has room before the ball is snapped.",
    ),
    rule(
      "Checks and the kill call",
      `<p>A <b>check</b>: he changes the play at the line, by what he sees. A <b>run-pass check</b> switches between the two.</p>` +
        `<p>The <b>kill</b> call: two plays are called in the huddle. "Kill" switches to the second.</p>`,
      "Reading is only useful if he can act on it. A check is a change of play at the line of scrimmage, based on what he sees. A run-pass check switches between a run and a pass: a light box can turn a pass into a run, and a heavy box can turn a run into a pass. The kill call works differently. Two plays are called in the huddle. If the defense shows what the first play cannot beat, he calls kill, and everyone switches to the second.",
    ),
    rule(
      "Motion, and the clock",
      `<p>Motion is a question he asks, as session 4 showed: how the defense answers can show man or zone.</p>` +
        `<p>The play clock is usually 40 seconds. The coach's voice in his helmet cuts off when 15 seconds remain.</p>`,
      "Two more pieces. Motion is a question the quarterback asks. As session four showed, how the defense answers can suggest man or zone. And all of this happens against the clock. The play clock is usually forty seconds. The coach's voice in the quarterback's helmet cuts off when fifteen seconds remain. So for the last fifteen seconds, the quarterback is on his own, and whatever he reads, he must decide. Pointing, shouting and changing the play happen in that window.",
    ),

    example(
      "Mac Jones against Seattle",
      `<p>Mac Jones, the backup, started on 29 Nov against Seattle and won 20-17, from 17-3 down.</p>` +
        `<p>A backup has the same job before the snap as a starter: the front, the safeties, the box and the leverage.</p>`,
      "On the twenty-ninth of November, Mac Jones, the Forty-Niners' backup, started against Seattle, and won twenty to seventeen after trailing seventeen to three. What he read on each snap is not on record here, so we will not guess. What we can say is general football. A backup has the same job before the snap as a starter. The front, the safeties, the box and the leverage are in front of him in the same order, and the same few seconds apply.",
    ),
    example(
      "Suppose: a check to a run",
      figure(
        defenseDiagram({
          offense: "21",
          defense: ALIGNMENTS.light,
          box: true,
          paths: [RUN],
        }),
        3,
        "A light box: check to a run.",
      ) +
        `<p>Suppose he calls a pass, and sees seven blockers against six in the box. He checks to a run.</p>` +
        `<p>Against a heavy box he checks the other way, to a pass.</p>`,
      "Now a case we draw ourselves, so treat it as a supposition. The quarterback calls a pass. At the line he reads a light box: seven blockers, linemen, the tight end and the fullback, against six defenders in the box. The run has the numbers. So he checks to a run, and the back goes through the gap between the center and the guard. It works the other way as well. Against a heavy box, he can check from a run to a pass. The look decides the play.",
    ),
    example(
      "Watch for",
      env(
        "note",
        "In the last seconds before the snap in the next 49ers game, does the quarterback point, shout or change the play?",
        { label: "Watch for" },
      ),
      "One thing to look for in the next Forty-Niners game. In the last seconds before the snap, watch the quarterback and not the ball. Does he point at a defender? Does he shout? Does the play change? Each one is a sign that he read something. If the whole offense then moves, and the play looks different from the huddle, you have seen a check. You now know the four things he was reading.",
    ),

    questionSlide({
      id: "nfl11-last-in-order",
      heading: "The order",
      stem: "A quarterback reads the front and the Mike, the safeties, the box, and then one more thing. What is last?",
      options: ["The play clock", "The safeties again", "Leverage"],
      answer: 2,
      why: "The order is the front and the Mike, the safeties, the box count, and last the leverage of each defender on his receiver.",
      say: "A quarterback reads the front and the Mike, the safeties, the box, and then one more thing. What is last? Tap the answer you think is right.",
      teaches: heading("Rules", "The order of the read"),
    }),
    questionSlide({
      id: "nfl11-room-inside",
      heading: "Where is the room?",
      stem: "A cornerback stands on the outside shoulder of his receiver. Where does the receiver have room?",
      options: ["Inside", "Outside", "Neither: the corner covers both"],
      answer: 0,
      why: "A defender on the outside shoulder, outside leverage, leaves room on the other side, inside. A defender on the inside shoulder leaves room outside.",
      say: "A cornerback stands on the outside shoulder of his receiver. Where does the receiver have room? Tap the answer you think is right.",
      teaches: heading("Rules", "Leverage"),
    }),
    questionSlide({
      id: "nfl11-kill-call",
      heading: "Kill",
      stem: "Two plays are called in the huddle. At the line the quarterback calls kill. What happens?",
      options: [
        "The offense runs the first play",
        "The offense runs the second play",
        "The offense calls a timeout instead",
      ],
      answer: 1,
      why: "The kill call switches to the second of the two plays that were called in the huddle.",
      say: "Two plays are called in the huddle. At the line the quarterback calls kill. What happens? Tap the answer you think is right.",
      teaches: heading("Rules", "Checks and the kill call"),
    }),
    questionSlide({
      id: "nfl11-helmet",
      heading: "The helmet",
      stem: "The play clock has 15 seconds left. What happens to the coach's voice in the quarterback's helmet?",
      options: ["It gets louder", "It switches to the defense", "It cuts off"],
      answer: 2,
      why: "The coach's voice in the helmet cuts off when 15 seconds remain on the play clock, which is usually 40 seconds. From then on the quarterback is on his own.",
      say: "The play clock has fifteen seconds left. What happens to the coach's voice in the quarterback's helmet? Tap the answer you think is right.",
      teaches: heading("Rules", "Motion, and the clock"),
    }),
    questionSlide({
      id: "nfl11-heavy-box-check",
      heading: "A heavy box",
      figure: defenseDiagram({
        offense: "11",
        defense: ALIGNMENTS.heavy,
        box: true,
      }),
      stem: "The call is a run. The quarterback sees eight in the box against six blockers. What can he check to?",
      options: ["A slower run", "A pass", "A kneel-down"],
      answer: 1,
      why: "Eight defenders in the box against six blockers favor the defense against a run, so a run-pass check can switch to a pass. A light box would favor the run.",
      say: "Look at the picture. The call is a run. The quarterback sees eight in the box against six blockers. What can he check to? Tap the answer you think is right.",
      teaches: heading("Cases", "Suppose: a check to a run"),
    }),
  ],
};

export default deck;
