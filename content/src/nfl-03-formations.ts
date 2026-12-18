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
import { backfieldPanels, fieldDiagram, type Zone } from "./nfl/diagrams";

/**
 * Session 3 of the NFL course: formations, where they line up. Principle: a formation puts threats
 * in places, and the defense must align to them, which sets the strength and where the space is.
 * Rules: where the quarterback stands, where the backs stand, the receiver sets, the strength (as
 * most teams count it, and teams differ), and tight splits. Cases: two drawn 49ers-style looks,
 * read for strength, space and what the defense must do, and one thing to watch for. The concepts
 * are common football knowledge. There is no claimed 2026 rate in this deck: the research note
 * has none for under center or for splits. This course has no fact ledger, as the person chose.
 */

/** The strong side below the line of scrimmage, on the right, and the space above it on the left. */
const STRONG_RIGHT: Zone = {
  x: 196,
  dy: 0,
  w: 158,
  h: 96,
  label: "strong side",
  tone: "blue",
};
const SPACE_LEFT: Zone = {
  x: 6,
  dy: -92,
  w: 166,
  h: 90,
  label: "space",
  tone: "amber",
};

const deck: DeckSource = {
  id: "nfl-03-formations",
  version: 1,
  title: "Formations: where they line up",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 3 of 16. A formation puts threats in places, and the defense must line up to them: where the quarterback and the backs stand, the receiver sets, the strength and tight splits. The two 49ers-style looks are drawn examples, not real plays.",
      "Welcome to session three of sixteen, on formations: where the eleven players line up. Personnel chose who is on the field. A formation chooses where they stand. This session covers where the quarterback and the backs stand, the receiver sets, the strength, and tight splits. The two Forty-Niners-style looks in the cases are drawn examples, not real plays. First the principle, then the rules, then the cases. Five questions close the session.",
    ),

    principle(
      "Threats in places",
      `<p>A formation is where the 11 players stand before the snap.</p>` +
        `<p>Each back, tight end and receiver is a <b>threat in a place</b>: a run here, a catch there.</p>` +
        `<p>The defense sees them all, and must line up to answer each one.</p>`,
      "Personnel chose who is on the field. A formation chooses where they stand. Each back, tight end and receiver is a threat in a place: a runner on this side, a receiver on that one. The defense can see all of them, and it has to line up to answer each one before the ball moves. So a formation is not decoration. It is the offense putting pressure on the defense, with nothing more than its choice of where to stand.",
    ),
    principle(
      "Strength and space",
      `<p>Where the threats stand decides two things.</p>` +
        `<p>The <b>strength</b>: which side has more of them.</p>` +
        `<p>The <b>space</b>: where the defense has fewer defenders to cover.</p>` +
        `<p>${hl("A formation puts threats in places, and the defense must align to them: it sets the strength and where the space is.")}</p>`,
      "Here is the principle. Where the threats stand decides two things. The first is the strength, which means which side of the field has more of them. The second is the space: where the defense has fewer defenders to cover. If the offense piles threats on one side, the defense must send defenders there, and the other side thins out. A formation puts threats in places, and the defense must align to them: it sets the strength and where the space is.",
    ),

    rule(
      "Where the quarterback stands",
      figure(
        backfieldPanels(["under", "shotgun", "pistol"]),
        1,
        "Three depths for the quarterback.",
      ) +
        `<p><b>Under center</b>: hands under the center. Easier for a run's timing, and for play action.</p>` +
        `<p><b>Shotgun</b>, about 5 yards back: a longer look at the defense.</p>` +
        `<p><b>Pistol</b>, 3 to 4 yards back: in between.</p>`,
      "First, where the quarterback stands. Under center, he has his hands under the center and stays close to the line. That makes a run's timing quicker, and it makes play action, a fake handoff, look real. In the shotgun he stands about five yards back, so he gets a longer look at the defense before the ball arrives. The pistol is in between, about three or four yards back, with a back directly behind him. Each is a trade between a quick run and a long look.",
    ),
    rule(
      "Where the backs stand",
      figure(
        backfieldPanels(["I", "offset", "split"]),
        2,
        "Three ways to stand two backs.",
      ) +
        `<p><b>I</b>: the fullback leads the runner downhill, to either side.</p>` +
        `<p><b>Offset</b>: the fullback starts a step to one side: a lead block that way, or help in protection.</p>` +
        `<p><b>Split</b>: two backs beside the quarterback, balanced. Each can block or release.</p>`,
      "Now the backs. In the I formation, the fullback stands right in front of the running back, behind the quarterback, and leads the runner downhill, to either side. In an offset look, the fullback starts a step to one side. That gives a lead block to that side, or extra help in pass protection. In split backs, two backs stand beside each other behind the quarterback, balanced. Each of them can block, or release into the pattern and catch the ball.",
    ),
    rule(
      "Two by two and three by one",
      figure(
        fieldDiagram({ set: "2x2", title: "2x2" }) +
          fieldDiagram({ set: "3x1", title: "3x1" }),
        3,
        "Two receivers a side, then three and one.",
      ) +
        `<p><b>2x2</b>: two receivers on each side. <b>3x1</b>: three on one side, called trips, and one on the other.</p>` +
        `<p>Tight ends and backs split wide count as receivers.</p>`,
      "Now the receivers. Coaches name a set by how many are on each side. Two by two means two receivers on each side of the center. Three by one means three on one side, called trips, and one on the other. Count everyone who can catch, so a tight end counts, and so does a back who is split out wide. You met that second point in session two: in the personnel code a back split wide is still a back, but for the count of receivers he stands with them.",
    ),
    rule(
      "Bunch, stack and empty",
      figure(
        fieldDiagram({ set: "bunch", title: "bunch" }) +
          fieldDiagram({ set: "stack", title: "stack" }) +
          fieldDiagram({ set: "empty", title: "empty" }),
        4,
        "Bunch, stack and empty.",
      ) +
        `<p><b>Bunch</b>: three receivers packed close. <b>Stack</b>: one behind another. <b>Empty</b>: no back with the quarterback.</p>`,
      "Three more shapes. A bunch is three receivers packed close together, so close that the defenders cover a crowd. A stack is one receiver lined up behind another, so a defender cannot tell which one will release first. Both are alignments, not counts: a bunch can be a three by one set, with its three receivers packed together. And an empty set has no back in the backfield with the quarterback. Everyone else is spread out, so the defense can see every threat, and the quarterback has no back to hand off to.",
    ),
    rule(
      "The strength",
      figure(
        fieldDiagram({
          set: "3x1",
          mirror: true,
          zones: [
            { ...STRONG_RIGHT, x: 6, label: "strong: 3 receivers" },
            {
              ...STRONG_RIGHT,
              label: "weak: 1 receiver",
              tone: "amber",
            },
          ],
        }),
        5,
        "Trips to the left: the strength.",
      ) +
        `<p>Count the receivers on each side, tight ends and backs split wide included. More: that side is <b>strong</b>.</p>` +
        `<p>On a tie, most teams call the tight end's side strong. Teams define it differently.</p>`,
      "The strength is a count. Count the receivers on each side of the center, tight ends and backs split wide included. The side with more is the strong side, as with the trips in the picture. On a tie, most teams call the tight end's side strong, because he is also a blocker for the run. But teams define it differently, so treat this as the common count, not as a law. The strength tells you where the defense must put extra defenders, and where it will be thin.",
    ),
    rule(
      "Tight splits",
      figure(
        fieldDiagram({ set: "2x2", title: "normal splits" }) +
          fieldDiagram({ set: "2x2", tight: true, title: "tight splits" }),
        6,
        "The same set, with tight splits below.",
      ) +
        `<p>A <b>tight split</b> puts receivers close to the line: room to break outside, and blocks on the inside.</p>` +
        `<p>Shanahan-style offenses, like the 49ers', are known for them.</p>`,
      "A split is the gap between a receiver and the player inside him. A tight split puts the receiver close to the line, a few steps from the tackle or tight end. Two things get easier. A receiver close in has room to break outside, because the defender is close too and the sideline is far away. And he is close enough to block on the inside, on a run. Offenses in the Shanahan style, like the Forty-Niners, are known for tight splits. We have no number for it, so we will not give one.",
    ),

    example(
      "A run look",
      figure(
        fieldDiagram({
          backfield: "offset",
          tight: true,
          defense: "base",
          shade: "right",
          title: "21, offset",
          zones: [STRONG_RIGHT, SPACE_LEFT],
        }),
        7,
        "A 49ers-style run look, drawn.",
      ) +
        `<p>Suppose: 21 personnel, an offset fullback, tight splits.</p>` +
        `<p><b>Strength</b>: the right, with the tight end and Z. <b>Space</b>: the left, with X alone.</p>` +
        `<p>The defense shades toward the right: a lead block is coming.</p>`,
      "Here is a look we draw ourselves. It is in the style of the Forty-Niners, but it is not a real play. Twenty-one personnel, an offset fullback, and tight splits. Read it. The strength is the right: the tight end and the flanker are both there, and the fullback has stepped that way. The space is on the left, where X stands alone. So the defense has to shade its linebackers and a safety toward the right, because a lead block is coming that way, and it gives up some room on the left.",
    ),
    example(
      "A pass look",
      figure(
        fieldDiagram({
          set: "3x1",
          defense: "nickel",
          shade: "right",
          title: "11, 3x1",
          zones: [STRONG_RIGHT, SPACE_LEFT],
        }),
        8,
        "A 49ers-style pass look, drawn.",
      ) +
        `<p>Suppose: 11 personnel, shotgun, trips to the right.</p>` +
        `<p><b>Strength</b>: the right, three to one. The defense needs three defenders on that side.</p>` +
        `<p><b>Space</b>: the left, where the tight end stands alone.</p>`,
      "A second drawn look, again not a real play. Eleven personnel, shotgun, with trips to the right. The strength is the right, three receivers against one. The defense needs three defenders on that side, here the nickel back, a corner and a safety, and it shades toward them. That leaves the space on the left, where the tight end stands alone with a corner and a deep safety to cover the rest. The formation has done its work before the snap: it chose where the defense is thick, and where it is thin.",
    ),
    example(
      "Watch for",
      env(
        "note",
        "In the next 49ers game, before the snap, find the strength: which side has more receivers? Then ask where the space is.",
        { label: "Watch for" },
      ),
      "One thing to look for in the next Forty-Niners game. Before the snap, find the strength. Count the receivers on each side: which side has more? Remember that a tight end counts, and so does a back split wide. Then ask where the space is. Look at the other side, and see how many defenders are standing there. You are doing what the defense does in the few seconds before the ball is snapped.",
    ),

    questionSlide({
      id: "nfl3-longest-look",
      heading: "Where to stand",
      stem: "A quarterback wants the longest possible look at the defense before the snap. Where should he stand?",
      options: ["Under center", "In the pistol", "In the shotgun"],
      answer: 2,
      why: "The shotgun puts the quarterback about 5 yards back, which gives the longest look at the defense. Under center is closest to the line, and the pistol is in between.",
      say: "A quarterback wants the longest possible look at the defense before the snap. Where should he stand? Tap the answer you think is right.",
      teaches: heading("Rules", "Where the quarterback stands"),
    }),
    questionSlide({
      id: "nfl3-name-the-backs",
      heading: "Name the backs",
      figure: fieldDiagram({ backfield: "offset", mirror: true }),
      stem: "How are the two backs standing in this picture?",
      options: ["In an I", "Offset", "Split"],
      answer: 1,
      why: "The fullback stands a step to one side, and the running back stands behind the quarterback. That is offset backs. In an I both stand in a line, and in split backs both stand beside the quarterback.",
      say: "Look at the picture. How are the two backs standing? Tap the answer you think is right.",
      teaches: heading("Rules", "Where the backs stand"),
    }),
    questionSlide({
      id: "nfl3-name-the-set",
      heading: "Name the set",
      figure: fieldDiagram({ set: "empty", mirror: true }),
      stem: "What is this set called?",
      options: ["Bunch", "Stack", "3x1 trips", "Empty"],
      answer: 3,
      why: "The quarterback is alone in the backfield and all five receivers are spread out, one of them a back split wide. That is an empty set. A bunch and a stack pack receivers close, and trips has one receiver on the other side.",
      say: "Look at the picture. What is this set called? Tap the answer you think is right.",
      teaches: heading("Rules", "Bunch, stack and empty"),
    }),
    questionSlide({
      id: "nfl3-which-side-strong",
      heading: "Which side is strong?",
      figure: fieldDiagram({ set: "stack", mirror: true }),
      stem: "By the common count, which side is strong in this picture?",
      options: ["The right", "The left", "Neither side"],
      answer: 0,
      why: "Count the receivers on each side, the tight end included: two on the left and two on the right. On a tie most teams call the tight end's side strong, and he stands on the right.",
      say: "Look at the picture. By the common count, which side is strong? Tap the answer you think is right.",
      teaches: heading("Rules", "The strength"),
    }),
    questionSlide({
      id: "nfl3-why-tight",
      heading: "Why tight?",
      stem: "A receiver lines up just a few steps from the tackle. What does that tight split make easier?",
      options: [
        "A deep route up the sideline",
        "A longer look at the defense",
        "A cut outside, and a block inside",
        "A count of the strength",
      ],
      answer: 2,
      why: "A tight split gives room to break outside, and puts the receiver close enough to block on the inside. A deep sideline route is no easier from there, and the other two do not depend on splits.",
      say: "A receiver lines up just a few steps from the tackle. What does that tight split make easier? Tap the answer you think is right.",
      teaches: heading("Rules", "Tight splits"),
    }),
  ],
};

export default deck;
