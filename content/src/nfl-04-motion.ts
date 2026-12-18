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
import { fieldDiagram, type ArrowSpec } from "./nfl/diagrams";

/**
 * Session 4 of the NFL course: motion and shifts. Principle: when the offense moves before the
 * snap, the defense must move too: the offense learns something, changes the strength, or gives a
 * player a running start. Rules: a shift and motion, the jet, orbit, return and across, and the
 * tell of a defender who follows (man) or passes the player along (zone), as a tendency. Cases: how
 * often the 49ers move (one tracker, trackers disagree), a drawn jet that opens a run, and one
 * thing to watch for. The concepts are common football knowledge; the one 2026 number is from a
 * research note of 18 December 2026. This course has no fact ledger, as the person chose.
 */

const SOURCE_MOTION = `<span class="small">muffed.ai team page, through Week 15: one tracker</span>`;

/** The slot receiver on the left runs flat across the formation, in front of the quarterback. */
const JET: ArrowSpec = {
  who: "slot",
  via: [
    [130, 54],
    [196, 58],
  ],
  motion: true,
  note: "the slot receiver on the left goes in jet motion: flat across the formation, in front of the quarterback",
};

/** The same trip, as the same receiver's defender sees it. */
const JET_FAR: ArrowSpec = {
  ...JET,
  via: [
    [130, 54],
    [250, 50],
  ],
  note: "the slot receiver on the left goes in motion across the formation",
};

const deck: DeckSource = {
  id: "nfl-04-motion",
  version: 1,
  title: "Motion and shifts",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 4 of 16. When the offense moves before the snap, the defense must move too: shifts and motion, jet, orbit, return and across, and what a defender's answer can tell you. The 49ers facts are as of 18 December 2026.",
      "Welcome to session four of sixteen, on motion and shifts. Session three read where the players stand. This session reads what happens when they move before the snap, and how the defense answers. We cover shifts and motion, four kinds of motion, and what a defender's reaction can tell you, with the Forty-Niners as our example. The Forty-Niners facts are as of the eighteenth of December, twenty twenty-six. First the principle, then the rules, then the cases. Five questions close the session.",
    ),

    principle(
      "The defense must answer",
      `<p>Before the snap, the offense may move, and the defense can see it.</p>` +
        `<p>If a player moves, the defense must move too, or let the picture change under it.</p>` +
        `<p>So a move before the snap is a question the offense asks.</p>`,
      "Here is the idea behind this session. Before the snap, the offense is allowed to move, and the defense can see it. If one player moves, the defense has two choices. It can move too, or it can stand still and let the picture change under it. Either way it has been made to do something. So a move before the snap is a kind of question that the offense asks, with the whole defense watching, and the answer is visible to anyone who knows where to look.",
    ),
    principle(
      "Why move?",
      `<p>A move before the snap does one of three things.</p>` +
        `<p>The offense <b>learns</b> something. It <b>changes the strength</b>. Or a player gets a <b>running start</b>.</p>` +
        `<p>${hl("When the offense moves before the snap, the defense must move too: the offense learns something, changes the strength, or gives a player a running start.")}</p>`,
      "Why would an offense move? It gets one of three things. It learns something, because the way the defense answers can show what coverage is coming. It changes the strength, because a receiver who crosses the formation changes which side has more receivers. Or a player gets a running start, so that he is at full speed when the ball is snapped. When the offense moves before the snap, the defense must move too: the offense learns something, changes the strength, or gives a player a running start.",
    ),

    rule(
      "A shift",
      figure(
        fieldDiagram({
          set: "2x2",
          arrows: [
            {
              who: "slot",
              via: [[140, 37]],
              motion: true,
              note: "the slot receiver moves in",
            },
            {
              who: "Z",
              via: [[272, 37]],
              motion: true,
              note: "the flanker moves in at the same time: a shift",
            },
          ],
        }),
        1,
        "A shift: two receivers move in together.",
      ) +
        `<p>A <b>shift</b>: two or more players change position at once.</p>` +
        `<p>Afterward all 11 must be set, still, for a full second before the snap.</p>`,
      "First, a shift. A shift is two or more players changing position at the same time. In the picture, the two outside receivers both move in together. After a shift, the rules say all eleven players must be set for a full second before the snap. So a shift always ends in a still picture. That is the point of it: the defense gets a moment to see the new formation, and has to line up to it. A shift changes the formation. Motion, which comes next, is something different.",
    ),
    rule(
      "Motion at the snap",
      `<p><b>Motion</b>: one player moving as the ball is snapped.</p>` +
        `<p>Only <b>one</b> player may be in motion at the snap, and he may not move toward the line: sideways or backward only.</p>` +
        `<p>The player is still moving when the ball comes, so the move is timed to the snap.</p>`,
      "Now motion. Motion means one player is moving at the moment the ball is snapped. The rules allow only one player to be in motion at the snap, and he may move sideways or backward, but never toward the line of scrimmage. That is different from a shift, where everyone must be still for a second first. With motion the player is moving as the ball arrives, so the move has to be timed to the snap, and that is why a motion player can arrive at the handoff at full speed.",
    ),
    rule(
      "Jet and orbit",
      figure(
        fieldDiagram({ set: "2x2", arrows: [JET] }) +
          fieldDiagram({
            set: "2x2",
            arrows: [
              {
                who: "RB",
                via: [
                  [212, 108],
                  [148, 110],
                  [100, 108],
                ],
                motion: true,
                note: "the back loops behind the quarterback: orbit motion",
              },
            ],
          }),
        2,
        "A jet, then an orbit.",
      ) +
        `<p><b>Jet</b>: a receiver runs flat across the formation at full speed, often timed to the snap.</p>` +
        `<p><b>Orbit</b>: a player runs behind the quarterback, in a loop.</p>`,
      "Now four names, two at a time. A jet is a receiver running flat across the formation at full speed. The ball is often snapped just as he reaches the quarterback, so he can take a handoff, or just be a threat. An orbit is a player who runs behind the quarterback, in a loop, to the other side. In the picture it is a back, and the loop takes him from one side of the quarterback to the other. A back or a tight end on orbit is a different problem for a defender than a receiver on a jet.",
    ),
    rule(
      "Return and across",
      figure(
        fieldDiagram({
          set: "2x2",
          arrows: [
            {
              who: "slot",
              via: [
                [170, 50],
                [170, 62],
                [108, 62],
              ],
              motion: true,
              note: "the slot receiver starts across and comes back: return motion",
            },
          ],
        }) +
          fieldDiagram({
            set: "2x2",
            arrows: [
              {
                who: "slot",
                via: [
                  [150, 56],
                  [292, 54],
                ],
                motion: true,
                note: "the slot receiver goes all the way across and stops on the other side",
              },
            ],
          }),
        3,
        "A return, then a trip across.",
      ) +
        `<p><b>Return</b>: he starts across and comes back.</p>` +
        `<p><b>Across</b>: a plain trip from one side to the other.</p>`,
      "And the other two. Return motion starts across the formation and then comes back to where he began. The defense has to decide whether to follow him, and then whether to come back as well. Across motion is the plain version: one trip from one side of the formation to the other, where he stops. After an across motion, the formation is a different one from the one he left, and the strength may have changed. So each of the four does something a little different, but each makes the defense show what it is doing.",
    ),
    rule(
      "Man and zone",
      `<p><b>Man</b>: each defender covers one receiver, and follows him.</p>` +
        `<p><b>Zone</b>: each defender covers an area, and passes a receiver along.</p>` +
        `<p>A move before the snap makes the defense show which it is.</p>`,
      "Before the tell, two words. Man coverage means each defender is assigned to one receiver, and follows him wherever he goes. Zone coverage means each defender protects an area of the field, and when a receiver leaves it, he passes that receiver along to the next defender. They are two different ways to cover the same play. And a move before the snap is a test of which one the defense is in, because a man defender has to follow, and a zone defender has no reason to.",
    ),
    rule(
      "The tell: man or zone",
      figure(
        fieldDiagram({
          set: "2x2",
          defense: "nickel",
          arrows: [
            JET_FAR,
            {
              who: "nickel",
              side: "defense",
              via: [
                [150, -24],
                [250, -28],
              ],
              note: "the nickel back runs with him across the formation",
            },
          ],
        }) +
          fieldDiagram({
            set: "2x2",
            defense: "nickel",
            arrows: [
              JET_FAR,
              {
                who: "S",
                side: "defense",
                near: 120,
                via: [[162, -80]],
                note: "the safety slides over one step; no one runs with him",
              },
            ],
          }),
        4,
        "Man, then zone.",
      ) +
        `<p>Followed across: suggests <b>man</b>. Passed along: suggests <b>zone</b>.</p>` +
        `<p class="small">A tendency: teams disguise.</p>`,
      "Here is why defenses care. When a receiver goes in motion, the defense answers, and the answer can tell the quarterback what is coming. A defender who runs with him across the formation suggests man coverage. Defenders who pass him along, each staying in his own area, suggest zone. It is only a tendency, because teams disguise: some will run with a player, then drop back into a zone.",
    ),

    example(
      "How often the 49ers move",
      `<p>On <b>about 60%</b> of plays, through Week 15, a 49ers player is in motion.</p>` +
        `<p>That is the most in the league by one tracker. Trackers disagree on what counts, so take it as a rough measure.</p>${SOURCE_MOTION}`,
      "How often do the Forty-Niners move someone before the snap? On about sixty percent of plays through week fifteen, and that is the most in the league, according to one tracker. Trackers disagree about what counts as motion, so treat the number as a rough measure, not a fact to the decimal. The point is that for this offense motion is not a trick kept for special plays. It is on most plays, so the defense has to read it nearly every time.",
    ),
    example(
      "A jet opens a run",
      figure(
        fieldDiagram({
          set: "2x2",
          defense: "nickel",
          arrows: [
            JET_FAR,
            {
              who: "nickel",
              side: "defense",
              via: [
                [150, -24],
                [250, -28],
              ],
              note: "the nickel back runs with him",
            },
            {
              who: "RB",
              via: [
                [192, 62],
                [104, 4],
              ],
              note: "the back runs left, to where the nickel back was",
            },
          ],
        }),
        5,
        "A drawn jet that opens a run.",
      ) +
        `<p>Suppose a receiver goes in jet motion. A defensive back runs with him, or the safeties rotate.</p>` +
        `<p>That can take a defender out of the run's way: the back runs where he left.</p>` +
        `<p class="small">Our drawing, not a 49ers play.</p>`,
      "Now a case we draw ourselves, so treat it as a supposition. Suppose the slot receiver goes in jet motion, flat across the formation. A defensive back has to answer: either one runs with him, as the nickel back does here, or the safeties rotate. Either way, a defender leaves the left side. The quarterback gives the ball to the back, who runs to the side the defender just left. The motion did not carry the ball. It moved a defender out of the run's way, a few steps before the snap.",
    ),
    example(
      "Watch for",
      env(
        "note",
        "In the next 49ers game, when someone moves before the snap, does a defender run with him across the field?",
        { label: "Watch for" },
      ),
      "One thing to look for in the next Forty-Niners game. When someone moves before the snap, watch the defense and not the motion. Does a defender run with him across the field? If one does, think man coverage. If the defenders pass him along, think zone. Remember it is only a tendency, because teams disguise. But you are now reading the question the offense asked, and the answer the defense gave, before the ball is snapped.",
    ),

    questionSlide({
      id: "nfl4-how-many-move",
      heading: "At the snap",
      stem: "The ball is about to be snapped. How many offensive players may be in motion, and which way?",
      options: [
        "None: all 11 must be set",
        "One, never toward the line",
        "Two, sideways only",
        "Any number, any way",
      ],
      answer: 1,
      why: "At the snap only one player may be in motion, and not toward the line. After a shift, all 11 must be set for a full second, but that is before motion, not at the snap.",
      say: "The ball is about to be snapped. How many offensive players may be in motion, and which way? Tap the answer you think is right.",
      teaches: heading("Rules", "Motion at the snap"),
    }),
    questionSlide({
      id: "nfl4-name-the-motion",
      heading: "Name the motion",
      figure: fieldDiagram({
        backfield: "pistol",
        set: "3x1",
        mirror: true,
        arrows: [
          {
            who: "slot",
            near: 102,
            via: [
              [150, 44],
              [260, 44],
            ],
            motion: true,
            note: "the inner slot receiver runs flat across the formation, in front of the quarterback",
          },
        ],
      }),
      stem: "What kind of motion is this?",
      options: ["A jet", "An orbit", "A shift"],
      answer: 0,
      why: "One receiver runs flat across the formation, in front of the quarterback, at speed: a jet. An orbit loops behind the quarterback, and a shift moves two or more players at once.",
      say: "Look at the picture. What kind of motion is this? Tap the answer you think is right.",
      teaches: heading("Rules", "Jet and orbit"),
    }),
    questionSlide({
      id: "nfl4-man-or-zone",
      heading: "What does it suggest?",
      figure: fieldDiagram({
        set: "3x1",
        defense: "nickel",
        shade: "right",
        arrows: [
          {
            who: "slot",
            near: 258,
            via: [
              [210, 52],
              [140, 50],
            ],
            motion: true,
            note: "the inner slot receiver goes in motion across the formation",
          },
          {
            who: "nickel",
            side: "defense",
            via: [
              [230, -26],
              [150, -30],
            ],
            note: "the nickel back runs with him across the formation",
          },
        ],
      }),
      stem: "A defender runs with the motion across the formation. What does that suggest?",
      options: [
        "A run, for sure",
        "Zone coverage, as a tendency",
        "Man coverage, as a tendency",
      ],
      answer: 2,
      why: "A defender who follows the motion across suggests man coverage. It is a tendency, not a certainty, because teams disguise.",
      say: "Look at the picture. A defender runs with the motion across the formation. What does that suggest? Tap the answer you think is right.",
      teaches: heading("Rules", "The tell: man or zone"),
    }),
    questionSlide({
      id: "nfl4-opens-a-run",
      heading: "The run that follows",
      stem: "A receiver goes in jet motion, and a defensive back runs with him. What can that do to the run that follows?",
      options: [
        "It makes the run illegal",
        "It forces the offense to pass",
        "Nothing: motion never moves a defender",
        "It can take a defender out of the run's way",
      ],
      answer: 3,
      why: "A jet motion moves the defensive backs, one running with him or the safeties rotating. That can take a defender out of the run's way. It is a chance, not a guarantee.",
      say: "A receiver goes in jet motion, and a defensive back runs with him. What can that do to the run that follows? Tap the answer you think is right.",
      teaches: heading("Cases", "A jet opens a run"),
    }),
    questionSlide({
      id: "nfl4-what-it-did",
      heading: "What did it do?",
      stem: "Before the snap the offense moves its tight end from the left side to the right, and now more receivers stand on the right. What did the motion do?",
      options: [
        "Changed the strength",
        "Gave a player a running start",
        "Told the offense it is zone",
      ],
      answer: 0,
      why: "More receivers now stand on the right, so the strength changed. A move before the snap can also tell the offense something or give a running start, but this one changed which side has more receivers.",
      say: "Before the snap the offense moves its tight end from the left side to the right, and now more receivers stand on the right. What did the motion do? Tap the answer you think is right.",
      teaches: heading("Principle", "Why move?"),
    }),
  ],
};

export default deck;
