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
import { fieldDiagram, type FieldSpec } from "./nfl/diagrams";
import { RUN_PLAYS, path } from "./nfl/offense-plays";

/**
 * Session 14 of the NFL course: play calling. Principle: a call is a bet on what the defense will
 * do, and a setup for later calls. Rules: the opening script and the call sheet, constraint plays
 * (the boot, the screen and the draw), tendencies that a defense charts and an offense breaks,
 * and who calls the plays. Cases: what the 49ers did in three 2026 games by shotgun or not, by
 * our count of ESPN's play-by-play (a range, with no single play named), a drawn sequence of an
 * early run and the same look later as a shot, and one thing to watch for. The concepts are
 * common football knowledge; the 2026 facts are from ESPN's play-by-play and its list of
 * play-callers. The situations of the call sheet are session 15's, and are only named here. This
 * course has no fact ledger, as the person chose.
 */

/** The look before the snap, as both drawings have it: the I, the tight end, X and Z, and a base defense. */
const LOOK = {
  backfield: "I",
  defense: "base",
  room: 14,
} as const satisfies FieldSpec;

/** The back's path wide to the right, as on outside zone: the run, and then the fake of it. */
const WIDE_RIGHT = [
  [236, 74],
  [286, 40],
  [310, -4],
] as const;

/** Early: outside zone to the tight end's side. Every lineman steps that way, in doubles. */
const EARLY = fieldDiagram({
  ...LOOK,
  arrows: [
    ...RUN_PLAYS["outside zone"].arrows.slice(0, 6),
    path(["RB"], WIDE_RIGHT, "the back runs wide to the right, with the ball", {
      label: "run",
    }),
  ],
});

/** The linebackers step up into the gaps, as they do for the run they have seen. */
const STEP_UP = [
  [110, 136, -36],
  [180, 180, -34],
  [250, 224, -36],
].map(([x, to, dy]) =>
  path(
    ["LB", x ?? 0],
    [[to ?? 0, dy ?? 0]],
    "a linebacker steps up into a gap",
    {
      side: "defense",
      move: true,
    },
  ),
);

/** Later: the same look, and the fake of the same path, with two receivers deep behind the second level. */
const LATER = fieldDiagram({
  ...LOOK,
  rings: [
    {
      who: "LB",
      near: 180,
      note: "the middle linebacker, who stepped up for the run",
    },
  ],
  arrows: [
    path(["RB"], WIDE_RIGHT, "the back fakes the same run to the right", {
      dotted: true,
    }),
    ...STEP_UP,
    {
      who: "TE",
      via: [],
      to: { who: "DL", near: 248 },
      note: "the tight end stays in and blocks the end",
    },
    path(
      ["Z"],
      [
        [346, -18],
        [346, -64],
        [300, -92],
      ],
      "the receiver on the right runs a deep post",
    ),
    path(
      ["X"],
      [
        [44, -34],
        [60, -77],
        [146, -78],
      ],
      "the receiver on the left runs a deep cross, behind the linebackers",
    ),
  ],
});

const deck: DeckSource = {
  id: "nfl-14-play-calling",
  version: 1,
  title: "Play calling",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 14 of 16. A call is a bet on what the defense will do, and a setup for later calls: the opening script, constraint plays, tendencies, and who calls the plays. The 49ers facts are as of 18 December 2026.",
      "Welcome to session fourteen of sixteen, on play calling. The first thirteen sessions showed what is on the field and what the quarterback does with it. This one asks why a coach called the play at all. We cover the opening script, constraint plays, tendencies, and who calls the plays for the Forty-Niners. The Forty-Niners facts are as of the eighteenth of December, twenty twenty-six. First the principle, then the rules, then the cases. Five questions close the session.",
    ),

    principle(
      "A bet on the defense",
      `<p>A coach does not call a play in the dark.</p>` +
        `<p>He calls it against what he expects the defense to do: its look, its habits, and what it has already seen.</p>` +
        `<p>Session 1 said every call is a bet on the next down. This is the other half: a bet on the defense.</p>`,
      "A coach does not call a play in the dark. He calls it against what he expects the defense to do: the look it shows, the habits it has, and what it has already seen in this game. In session one we said that every call is a bet on the next down. This is the other half of the bet. It is a bet on the defense.",
    ),
    principle(
      "A setup for later",
      `<p>Each call also changes what the defense expects next.</p>` +
        `<p>A run now makes the same look a better pass later.</p>` +
        `<p>${hl("A call is a bet on what the defense will do, and a setup for later calls.")}</p>`,
      "A call does one more thing. It changes what the defense expects next. A run now makes the same look a better pass later, because the defense has seen the run and will be ready for it. So here is the principle. A call is a bet on what the defense will do, and a setup for later calls. The rest of the session is how coaches plan those bets, and how a defense tries to see them coming.",
    ),

    rule(
      "The script and the sheet",
      `<p>Many coaches plan their first 15 or so plays in advance: the <b>opening script</b>. It tests how the defense answers each look.</p>` +
        `<p>The <b>call sheet</b> sorts plays by situation: first and 10, third and short, the red zone, two minutes, backed up.</p>` +
        `<p class="small">Session 15 takes the situations one at a time.</p>`,
      "Two tools. The first is the opening script. Many coaches plan their first fifteen or so plays in advance. The point is not only to score. It is to see how the defense answers each look, so that the coach learns something early, while the plays are cheap to test. The second is the call sheet. It sorts the plays by situation: first and ten, third and short, the red zone, the last two minutes, and when the offense is backed up. When the situation comes, the coach looks at one list, not the whole book. Session fifteen takes the situations one at a time.",
    ),
    rule(
      "Constraint plays",
      `<p>A <b>constraint play</b> punishes the defender who stops the base play.</p>` +
        `<p>The <b>boot</b> punishes the end who chases a zone run: the quarterback rolls away from the fake (session 6).</p>` +
        `<p>The <b>screen</b> punishes hard rushers: let them come, then throw short behind them.</p>` +
        `<p>The <b>draw</b> punishes rushers and deep drops: it looks like a pass, then the back runs.</p>`,
      "The idea is sequencing. A constraint play punishes the defender who is stopping the base play. If the defensive end chases a zone run down the line, the boot punishes him, because the quarterback rolls away from the fake, as in session six. If the rushers come hard, the screen punishes them. The quarterback lets them come, and throws short, behind them, to a receiver with blockers in front of him. And if the defense rushes hard and also drops deep, the draw punishes both. It looks like a pass, and then the back runs, once the rushers have gone past and the defenders have dropped.",
    ),
    rule(
      "Tendencies",
      `<p>Defenses <b>chart</b> what an offense does from each look.</p>` +
        `<p>Breaking your own tendency is a call too.</p>` +
        `<p>At halftime both sides adjust to what they saw.</p>`,
      "Defenses keep records. They chart what an offense does from each look, so that a look tells them what is coming. That is a problem for the offense, and the answer is that breaking your own tendency is a call too. If the defense knows that a look means a run, then a pass from that look has the best chance of any pass. And the same goes the other way, at halftime. Both sides adjust to what they saw in the first half: the defense to the plays that worked, and the offense to the way the defense answered them.",
    ),
    rule(
      "Who calls",
      `<p>By ESPN's list of play-callers, Kyle Shanahan calls the 49ers' plays himself. Klay Kubiak is the offensive coordinator.</p>` +
        `<p>The call reaches the quarterback by helmet radio. It cuts off at 15 seconds on the play clock, and he can still check at the line (session 11).</p>`,
      "A word on who makes these bets. By ESPN's list of play-callers, Kyle Shanahan calls the Forty-Niners' plays himself. Klay Koo-bee-ack is the offensive coordinator. The call reaches the quarterback by helmet radio. As session eleven said, the coach's voice cuts off at fifteen seconds on the play clock, and after that the quarterback can still check at the line. So the bet is the coach's, and the last look at the defense is the quarterback's.",
    ),

    example(
      "What a defense would chart",
      `<p>By our count of ESPN's play-by-play, in three games (25 Oct, 29 Nov, 17 Dec), roughly:</p>` +
        `<p><b>Not in shotgun</b>: about two thirds to three quarters were runs.</p>` +
        `<p><b>In shotgun</b>: about three quarters to nine tenths were passes.</p>` +
        `<p>A defense charts exactly this. The passes <b>not</b> in shotgun punish a defense that plays it.</p>`,
      "Now the Forty-Niners. We counted the snaps in ESPN's play-by-play for three games, the twenty-fifth of October, the twenty-ninth of November and the seventeenth of December. Scrambles count as passes, and penalties, kicks and kneel-downs are left out. Roughly, when the quarterback was not in the shotgun, by ESPN's tag, about two thirds to three quarters of the snaps were runs. When he was in the shotgun, about three quarters to nine tenths were passes. That is exactly what a defense charts. And the passes that came from outside the shotgun are the calls that punish a defense that plays the tendency. We are not naming any single play. It is a rough count, not a league rank.",
    ),
    example(
      "Same look",
      figure(EARLY, 1, "Early: outside zone to the right.") +
        figure(LATER, 2, "Later: the same look, and the linebackers step up.") +
        `<p class="small">Our drawings, not a 49ers play.</p>`,
      "A case that we draw ourselves, so treat it as a supposition. Early in the game, the offense runs outside zone from the I formation, and it gains yards. The defense charts it. Later, the same I formation, the same look. This time the back fakes the run, the tight end stays in to block, and two receivers run deep: Yankee, from session seven. The linebackers, the middle one ringed, step up for the run they have seen, and the crossing route ends in the space behind them. The defense charted the run, and the shot punishes it. That is a call as a setup for a later call.",
    ),
    example(
      "Watch for",
      env(
        "note",
        "After a big gain in the next 49ers game, what comes next from the same look?",
        { label: "Watch for" },
      ),
      "One thing to look for in the next Forty-Niners game. After a big gain, watch the next play from the same look. Does the offense repeat it, because it worked? Or does it call the other half of the bet, the play that punishes the defense for believing the first one? Either way, you are watching the setup, and the call it was a setup for.",
    ),

    questionSlide({
      id: "nfl14-script",
      heading: "The first plays",
      stem: "Why do many coaches script their first 15 or so plays?",
      options: [
        "To avoid ever running the same play twice",
        "To see how the defense answers each look",
        "So the quarterback never has to check at the line",
      ],
      answer: 1,
      why: "The opening script tests how the defense answers each look, so the coach learns early, while the plays are cheap to test.",
      say: "Why do many coaches script their first fifteen or so plays? Tap the answer you think is right.",
      teaches: heading("Rules", "The script and the sheet"),
    }),
    questionSlide({
      id: "nfl14-chasing-end",
      heading: "The defensive end",
      stem: "The defensive end chases the zone run down the line every time. Which call punishes him?",
      options: [
        "The boot: the quarterback rolls away from the fake",
        "Another zone run to the same side",
        "A throw straight down the middle",
      ],
      answer: 0,
      why: "The boot punishes the end who chases the run: the quarterback fakes it and rolls away from him, to the side he left.",
      say: "The defensive end chases the zone run down the line every time. Which call punishes him? Tap the answer you think is right.",
      teaches: heading("Rules", "Constraint plays"),
    }),
    questionSlide({
      id: "nfl14-break-it",
      heading: "From the same look",
      stem: "A defense has charted that an offense runs from one look. The offense calls a pass from it. What is that?",
      options: [
        "A penalty on the offense",
        "A mistake: a look must always get the same play",
        "A call that breaks its own tendency",
      ],
      answer: 2,
      why: "Breaking your own tendency is a call too. If the defense expects a run from that look, a pass from it has the best chance of any pass.",
      say: "A defense has charted that an offense runs from one look. The offense calls a pass from it. What is that? Tap the answer you think is right.",
      teaches: heading("Rules", "Tendencies"),
    }),
    questionSlide({
      id: "nfl14-not-shotgun",
      heading: "Not in shotgun",
      stem: "By our count of three games, what did the 49ers mostly do when the quarterback was not in shotgun?",
      options: [
        "Passed, about three quarters to nine tenths of the time",
        "Ran, about two thirds to three quarters of the time",
        "Ran and passed about equally",
      ],
      answer: 1,
      why: "By our count of ESPN's play-by-play, about two thirds to three quarters of the snaps not in shotgun were runs, and about three quarters to nine tenths in shotgun were passes. A defense charts exactly that.",
      say: "By our count of three games, what did the Forty-Niners mostly do when the quarterback was not in shotgun? Tap the answer you think is right.",
      teaches: heading("Cases", "What a defense would chart"),
    }),
    questionSlide({
      id: "nfl14-same-look",
      heading: "Later in the game",
      stem: "Early the offense runs outside zone from the I and gains. Later the same look is a deep pass off a run fake. What makes it work?",
      options: [
        "Deep passes are open whenever a team has just run the ball",
        "The offense has more players on the field than the defense",
        "The defense charted the run, so its second level steps up",
      ],
      answer: 2,
      why: "A call is also a setup for later calls: the defense has charted the run, so linebackers and safeties step up, and the shot goes into the space behind them.",
      say: "Early the offense runs outside zone from the I and gains. Later the same look is a deep pass off a run fake. What makes it work? Tap the answer you think is right.",
      teaches: heading("Cases", "Same look"),
    }),
  ],
};

export default deck;
