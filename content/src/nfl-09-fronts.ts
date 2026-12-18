import {
  env,
  figure,
  hl,
  questionSlide,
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
  frontDiagram,
  techniqueLadder,
  type PathSpec,
} from "./nfl/defense-plays";

/**
 * Session 9 of the NFL course: fronts and pressure. Principle: the front gives each defender a gap;
 * a run attacks the gap the front left thin, and a pressure attacks the protection's count. Rules:
 * technique numbers (one common system), odd and even fronts, the box count, the blitz, simulated
 * pressure and stunts. Cases: Raheem Morris's five-man fronts (ESPN, August 2026), the goal-line
 * stand in Melbourne (the front is not in the research), a drawn simulated pressure, and one thing
 * to watch for. The concepts are common football knowledge; the 2026 facts are from a research note
 * of 18 December 2026. This course has no fact ledger, as the person chose.
 */

const SHOTGUN = lookFormation({ backfield: "shotgun", set: "2x2" });

/** A linebacker on the right comes through the A gap. */
const BLITZ: PathSpec = {
  kind: "rush",
  who: "LB",
  near: 210,
  via: [
    [192, -8],
    [192, 40],
  ],
  note: "a linebacker on the right rushes through the A gap",
};

/** The end on the right does not rush: he drops to the flat. */
const DROP: PathSpec = {
  kind: "move",
  who: "DL",
  near: 240,
  via: [[268, -56]],
  note: "the end on the right drops back to the flat",
};

/** Two linemen swap paths: the tackle goes to the outside, and the end crosses inside. */
const STUNT: PathSpec[] = [
  {
    kind: "rush",
    who: "DL",
    near: 216,
    via: [[262, 46]],
    note: "the tackle crosses to the outside",
  },
  {
    kind: "rush",
    who: "DL",
    near: 240,
    via: [[194, 46]],
    note: "the end crosses to the inside",
  },
];

const deck: DeckSource = {
  id: "nfl-09-fronts",
  version: 1,
  title: "Fronts and pressure",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 9 of 16. The front gives each defender a gap: technique numbers, odd and even fronts, the box, and three kinds of pressure. The drawn alignments are examples, not real plays. The 49ers facts are as of 18 December 2026.",
      "Welcome to session nine of sixteen, on fronts and pressure. The earlier sessions built runs and passes for the offense. Now we turn to the defense. We cover the technique numbers, odd and even fronts, the box, and three ways to bring pressure: the blitz, simulated pressure and the stunt. The drawn alignments are examples, not real plays. The Forty-Niners facts are as of the eighteenth of December, twenty twenty-six. First the principle, then the rules, then the cases. Five questions close the session.",
    ),

    principle(
      "A gap each",
      `<p>A run has to go through a <b>gap</b>, a space between two linemen.</p>` +
        `<p>The <b>front</b> is how the defensive linemen and linebackers line up. It gives each defender a gap to hold, or a player to take on.</p>` +
        `<p>Session 5 named the gaps, A to D.</p>`,
      "Every run has to go through a gap, a space between two offensive linemen. Session five named those gaps, A, B, C and D. The front is how the defensive linemen and linebackers line up, and it gives each defender a gap to hold, or a player to take on. If every gap has a defender, the run has nowhere easy to go. So the front is the defense's first answer to a run, and it is set before the ball moves.",
    ),
    principle(
      "Thin and counted",
      `<p>No defense can fill every gap, so one is thinner than the rest.</p>` +
        `<p>A run attacks that thin gap. A pressure attacks the protection's <b>count</b>: more rushers than blockers.</p>` +
        `<p>${hl("The front gives each defender a gap. A run attacks the gap the front left thin; a pressure attacks the protection's count.")}</p>`,
      "No defense has enough players to fill every gap, so one gap is always thinner than the rest. A run attacks that gap. A pressure is a different kind of attack. It does not look for a thin gap. It tries to bring more rushers than the offense has blockers, so that someone is free. Here is the principle. The front gives each defender a gap. A run attacks the gap the front left thin; a pressure attacks the protection's count.",
    ),

    rule(
      "Techniques and gaps",
      figure(
        techniqueLadder(),
        1,
        "The technique numbers, and the gaps below the line.",
      ) +
        `<p>A <b>technique</b> is the number for where a lineman lines up: 1 a shade on the center, 3 the guard's outside shoulder, 5 the tackle's, 9 outside the tight end.</p>` +
        `<p>A <b>wide 9</b> stands far out: a better angle to the passer, a wider lane for a run.</p>` +
        `<p class="small">One common system. Teams differ, mostly on 6 and 7.</p>`,
      "Linemen are named by technique, a number for where they line up. Zero is head up on the center. One is a shade on the center's shoulder, whose job is the A gap. Three is on the guard's outside shoulder, and five is on the tackle's outside shoulder. Nine is outside the tight end, and a wide nine lines up even farther out. That gives a better angle to the passer, and a wider lane for a runner. This is one common system. Teams differ, mostly on six and seven.",
    ),
    rule(
      "Odd and even fronts",
      figure(
        frontDiagram({
          down: [
            [5, "left"],
            [3, "left"],
            [1, "right"],
            [5, "right"],
          ],
          backers: 3,
        }) +
          frontDiagram({
            down: [
              [5, "left"],
              [0, "right"],
              [5, "right"],
            ],
            backers: 4,
          }),
        2,
        "Four down linemen, then three.",
      ) +
        `<p>Count the down linemen. <b>Even</b>: four. <b>Odd</b>: three or five.</p>` +
        `<p>An odd front usually has a lineman head up on the center.</p>`,
      "Now count the linemen who have a hand down. Four is an even front, as in the first picture, with three linebackers behind. Three is an odd front, as in the second, with four linebackers. Five down linemen is odd as well. An odd front usually has a lineman head up on the center, a zero technique, so the center cannot easily help a guard. An even front leaves the center free, and puts the linemen on the shoulders. It is a count, not a quality.",
    ),
    rule(
      "The box",
      figure(
        defenseDiagram({
          offense: "12",
          defense: ALIGNMENTS.light,
          box: true,
        }) +
          defenseDiagram({
            offense: "12",
            defense: ALIGNMENTS.heavy,
            box: true,
          }),
        3,
        "A light box, then a heavy one.",
      ) +
        `<p>The <b>box</b>: between the tackles, about 5 yards deep. Six or fewer defenders is light; eight or more, heavy.</p>` +
        `<p>A run is favored when the blockers outnumber the box.</p>`,
      "The box is the area between the offensive tackles, about five yards deep. The defenders in it are the ones who can stop a run quickly. Six or fewer is a light box, and eight or more is a heavy box. These are rough numbers. The offense counts its blockers: linemen, tight ends and the fullback. When the blockers outnumber the box, as in the first picture, a run is favored. When the box has more, as in the second, the defense has the extra man.",
    ),
    rule(
      "A blitz",
      figure(
        defenseDiagram({
          offense: SHOTGUN,
          defense: ALIGNMENTS.light,
          paths: [BLITZ],
        }),
        4,
        "A blitz: five rush, one of them a linebacker.",
      ) +
        `<p>A <b>blitz</b>: five or more rush. A player who normally covers, a linebacker or a defensive back, is added.</p>` +
        `<p>A <b>five-man front</b> is only where they line up: an alignment, not a blitz.</p>`,
      "Now pressure, which comes in three kinds. The first is the blitz. A blitz sends five or more rushers, and the extra ones come from players who normally cover, a linebacker or a defensive back. In the picture, a linebacker comes through the A gap with the four linemen, so five rush. Be careful with a five-man front. That is only where the defenders line up, five of them on the line. It is an alignment, and it does not tell you who will rush.",
    ),
    rule(
      "Simulated pressure and stunts",
      figure(
        defenseDiagram({
          offense: SHOTGUN,
          defense: ALIGNMENTS.light,
          paths: STUNT,
        }),
        5,
        "A stunt: two linemen swap paths.",
      ) +
        `<p><b>Simulated pressure</b>: still four rush, but from unexpected places. A linebacker rushes and a lineman drops.</p>` +
        `<p>A <b>stunt</b>: two linemen swap paths, so a blocker meets the wrong man.</p>`,
      "The other two kinds keep the rush at four. Simulated pressure sends four, but from unexpected places: a linebacker rushes, and a lineman drops back into coverage. The offense counted the wrong four. A stunt is also four rushers, but two linemen swap paths. In the picture the tackle crosses to the outside, and the end crosses to the inside. A blocker who follows his man may let the other through. Both ask the protection a question without adding a rusher.",
    ),

    example(
      "A five-man front",
      figure(
        frontDiagram({
          down: [
            [5, "left"],
            [3, "left"],
            [0, "right"],
            [3, "right"],
            [5, "right"],
          ],
          backers: 2,
        }),
        6,
        "A five-man front, drawn as an example.",
      ) +
        `<p>Raheem Morris, the 49ers' new defensive coordinator, uses five-man fronts and a hybrid linebacker, the "fever backer" (ESPN, August 2026). Nick Bosa plays on the edge.</p>` +
        `<p>In Melbourne on 10 Sep, the Rams were stopped on fourth and goal at the 1.</p>`,
      "Here is the Forty-Niners' defense. Raheem Morris, the new defensive coordinator, uses five-man fronts and a hybrid linebacker called the fever backer, according to ESPN in August twenty twenty-six. Nick Bosa plays on the edge. The picture is our own drawing of a five-man front, not a real snap. In Melbourne on the tenth of September, the Rams were stopped on fourth and goal at the one. Which front they used is not on record here. But at the goal line there is no room behind it, so every gap needs a body.",
    ),
    example(
      "Suppose: simulated pressure",
      figure(
        defenseDiagram({
          offense: SHOTGUN,
          defense: ALIGNMENTS.light,
          paths: [BLITZ, DROP],
        }),
        7,
        "A drawn simulated pressure.",
      ) +
        `<p>Suppose a linebacker comes through the A gap and the end on the right drops to the flat.</p>` +
        `<p>Four still rush, but the protection counted the wrong four.</p>` +
        `<p class="small">Our drawing, not a 49ers play.</p>`,
      "Now a case we draw ourselves, so treat it as a supposition. A linebacker comes through the A gap, and the end on the right does not rush. He drops back to the flat. Count the rushers: still four. But the offense, which expected the end to come, has a blocker on a man who is not rushing, and a linebacker arriving with no one assigned to him. The quarterback sees pressure from a place where nobody stood a moment ago.",
    ),
    example(
      "Watch for",
      env(
        "note",
        "Before the snap in the next 49ers game, count the box: how many defenders stand between the tackles?",
        { label: "Watch for" },
      ),
      "One thing to look for in the next Forty-Niners game. Before the snap, count the box: how many defenders stand between the tackles, about five yards deep? Six or fewer is light, and eight or more is heavy. Then count the offense's blockers. You are doing what the quarterback does at the line, and you will see why some runs have room, and some do not, before the ball is even snapped.",
    ),

    questionSlide({
      id: "nfl9-which-technique",
      heading: "Name the technique",
      figure: frontDiagram({
        down: [
          [3, "left"],
          [1, "left"],
          [3, "right"],
          [5, "right"],
        ],
        backers: 3,
        ask: 3,
      }),
      stem: "Which technique is the lineman marked ? on the right?",
      options: ["1", "3", "5", "9"],
      answer: 2,
      why: "He lines up on the outside shoulder of the offensive tackle: that is the 5 technique. A 3 is on the guard's outside shoulder, and a 9 is outside the tight end.",
      say: "Look at the picture. Which technique is the lineman marked with a question mark on the right? Tap the answer you think is right.",
      teaches: heading("Rules", "Techniques and gaps"),
    }),
    questionSlide({
      id: "nfl9-odd-or-even",
      heading: "Odd or even?",
      stem: "A defense has five down linemen and two linebackers behind them. Is it an odd front or an even front?",
      options: ["Odd", "Even", "Neither: a front is only the linebackers"],
      answer: 0,
      why: "Count the down linemen: three or five is an odd front, and four is an even front.",
      say: "A defense has five down linemen and two linebackers behind them. Is it an odd front or an even front? Tap the answer you think is right.",
      teaches: heading("Rules", "Odd and even fronts"),
    }),
    questionSlide({
      id: "nfl9-who-has-the-numbers",
      heading: "Who has the numbers?",
      figure: defenseDiagram({
        offense: "11",
        defense: ALIGNMENTS.heavy,
        box: true,
      }),
      stem: "Six blockers face eight defenders in the box. Who has the numbers for a run?",
      options: ["The offense", "The defense", "Neither: it is a tie"],
      answer: 1,
      why: "A run is favored when the blockers outnumber the box. Here the box has two more defenders than the offense has blockers, so the defense has the extra men.",
      say: "Look at the picture. Six blockers face eight defenders in the box. Who has the numbers for a run? Tap the answer you think is right.",
      teaches: heading("Rules", "The box"),
    }),
    questionSlide({
      id: "nfl9-what-is-it-called",
      heading: "What is it called?",
      stem: "A linebacker rushes, a lineman drops into coverage, and four rush in all. What is it called?",
      options: [
        "A blitz with a linebacker",
        "A stunt by two linemen",
        "Simulated pressure",
      ],
      answer: 2,
      why: "Only four rush, so it is not a blitz. It comes from unexpected places: a linebacker rushes and a lineman drops. A stunt has two linemen swap paths.",
      say: "A linebacker rushes, a lineman drops into coverage, and four rush in all. What is it called? Tap the answer you think is right.",
      teaches: heading("Rules", "Simulated pressure and stunts"),
    }),
    questionSlide({
      id: "nfl9-five-man-front",
      heading: "A five-man front",
      stem: "Before the snap, a defense shows a five-man front. What does that tell you?",
      options: [
        "Five defenders will rush the passer",
        "It is an alignment, not a blitz",
        "A blitz is coming from the secondary",
      ],
      answer: 1,
      why: "A five-man front is where five defenders line up, on the line of scrimmage. It does not say who will rush: a blitz sends a player who normally covers.",
      say: "Before the snap, a defense shows a five-man front. What does that tell you? Tap the answer you think is right.",
      teaches: heading("Cases", "A five-man front"),
    }),
  ],
};

export default deck;
