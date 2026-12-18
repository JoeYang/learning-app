import {
  env,
  figure,
  hl,
  questionSlide,
  table,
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
import {
  fieldDiagram,
  personnelStrip,
  renderScene,
  scene,
} from "./nfl/diagrams";

/**
 * Session 2 of the NFL course: who is on the field. Principle: substitutions come before the
 * formation, and the defense answers with its own. Rules: the two-digit code, the code on the
 * field, the roster and not the spot, base, nickel and dime, and a tilt, not a rule. Cases: the
 * 49ers' mix, a fullback who catches, and one thing to watch for. The concepts are common football
 * knowledge; the 2026 facts are from one research note of 18 December 2026. This course has no
 * fact ledger, as the person chose.
 */

const SOURCE_SUMER = `<span class="small">SumerSports personnel tendencies, 851 plays through Week 15</span>`;
const SOURCE_PLAYS = `<span class="small">ESPN play-by-play, 17 Dec; 49ers.com depth chart, 14 Dec</span>`;

/** The picture of the second question: a new one, and no words in it say what the personnel is. */
const LINED_UP = renderScene(
  scene({ offense: "12", out: "TE" }),
  "An offense lined up with one back behind the quarterback. Its players are labelled RB, TE, TE, X and Z.",
);

const deck: DeckSource = {
  id: "nfl-02-personnel",
  version: 1,
  title: "Personnel: who is on the field",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 2 of 16. Substitutions come before the formation: the two-digit personnel code, how a defense answers with base, nickel or dime, and the 49ers' own mix. The 49ers facts are as of 18 December 2026.",
      "Welcome to session two of sixteen, on personnel: who is on the field. Before any formation, a coach has already chosen eleven players. This session reads that choice, and the way the defense answers it, with the Forty-Niners as our example. The Forty-Niners facts are as of the eighteenth of December, twenty twenty-six. First the principle, then the rules, then the cases. Five questions close the session.",
    ),

    principle(
      "Substitutions come first",
      `<p>A play starts with a choice: which 11 players run onto the field.</p>` +
        `<p>Teams can swap players between any two plays. Only then do the 11 line up.</p>` +
        `<p>So the formation is the second decision. The first is who is on the field.</p>`,
      "Here is the idea behind this session. A football play does not start when the players line up. It starts a moment earlier, when a coach decides which eleven players run onto the field. Teams can swap players between any two plays, so that choice is made fresh every time. Only after that do the eleven decide where to stand. So the formation, which is what most fans watch, is the second decision. The first decision, who is on the field, is made before the defense sees anyone line up.",
    ),
    principle(
      "Who is on the field",
      `<p>Five linemen and the quarterback are usually the same. The other five spots are a choice: backs, tight ends, receivers.</p>` +
        `<p>${hl("Who is on the field decides what can happen, and the defense answers with its own substitutions.")}</p>`,
      "So here is the principle. Five linemen and the quarterback are usually the same. The other five spots are a choice: running backs, tight ends, receivers. A back can run and block, a tight end can block and catch, and a receiver stretches the field. So each choice limits what the offense can do next, and it tells the defense what to expect. The defense sees who has come on, and answers with its own substitutions. Who is on the field decides what can happen, and the defense answers with its own substitutions.",
    ),

    rule(
      "The two-digit code",
      figure(
        personnelStrip(["11", "12", "21", "22", "13"]),
        1,
        "Five common codes, five boxes each.",
      ) +
        `<p>The first digit counts the backs. The second counts the tight ends. The receivers are what is left of 5.</p>`,
      "Coaches and broadcasters name each group with two digits. The first digit counts the backs, which means running backs and fullbacks. The second counts the tight ends. The receivers are simply what is left of five, because there are five spots beyond the linemen and the quarterback. So eleven personnel is one back, one tight end and three receivers. Twenty-one is two backs, one tight end and two receivers. Twelve swaps a receiver for a second tight end. Say the digits as a number: twenty-one personnel.",
    ),
    rule(
      "The code on the field",
      figure(
        fieldDiagram({ offense: "21", defense: "base", legend: true }),
        2,
        "21 against a base defense. A sketch, not to scale.",
      ) +
        `<p>Count the offense: two backs (FB, RB), one tight end (TE), two receivers (X and Z).</p>`,
      "Here is twenty-one personnel on the field. The heavy line is the line of scrimmage. Below it is the offense: five linemen, with the square for the center, then the quarterback. Behind him are two backs, the fullback and the running back. The tight end stands at the end of the line, and the two receivers, called X and Z by coaches, are split wide. The marks above the line are the defense. Count the offense and you get the code. This is only a sketch: where the same players can stand is the subject of session three.",
    ),
    rule(
      "The roster, not the spot",
      figure(
        fieldDiagram({ offense: "11", out: "RB" }),
        3,
        "11 personnel. The RB is out wide, and still a back.",
      ) +
        `<p>The code counts players by their roster position, not by where they stand.</p>` +
        `<p>A back or a tight end split wide keeps his count.</p>`,
      "Here is the trap. The code counts players by their position on the roster, not by where they stand. In this picture the running back has been sent out wide, so the backfield is empty and four players are spread across the field. But he is still a running back, so the code still counts one back, one tight end and three receivers: eleven personnel. A tight end split wide is still a tight end, too. A coach can do this on purpose, to see who the defense sends out to cover a back.",
    ),
    rule(
      "The defense answers",
      figure(
        fieldDiagram({ offense: "11", defense: "nickel", legend: true }),
        4,
        "11 against nickel.",
      ) +
        `<p><b>Base</b>: 4 defensive backs, two corners and two safeties. <b>Nickel</b>: 5. <b>Dime</b>: 6.</p>` +
        `<p>Three receivers: a linebacker comes off, a third corner comes on.</p>`,
      "The defense counts too, and it counts its defensive backs. A base defense has four: two corners and two safeties. Against three receivers, a defense often takes a linebacker off and puts a third corner on, the nickel back. That makes five defensive backs, and it is called nickel. Add a sixth defensive back, usually in place of another linebacker, and it is called dime. In the picture, eleven personnel faces nickel: a defender for each receiver, and two safeties behind them.",
    ),
    rule(
      "A tilt, not a rule",
      `<p><b>Heavy against light</b>: more backs and tight ends, against a defense with more defensive backs. More blockers than big defenders: the odds tilt toward the run.</p>` +
        `<p><b>A back who catches</b>, with a linebacker to cover him: the odds tilt toward the pass.</p>` +
        `<p class="small">These are tendencies. No code means run or pass.</p>`,
      "Now, what do the choices tell you? Two tendencies. First, a heavy offense against a light defense. If the offense has two backs and a tight end, and the defense has answered with extra defensive backs, the offense has more blockers than the defense has big players near the line. The odds tilt toward the run. Second, a back or tight end who can catch, matched against a linebacker. That matchup favors the offense, so the odds tilt toward the pass. These are tendencies only. A team can throw from any group, and run from any group.",
    ),

    example(
      "The 49ers' mix",
      table(
        1,
        "The 49ers by personnel, share of plays.",
        ["Personnel", "Share"],
        [
          ["11", "about 34%"],
          ["21", "33%"],
          ["12", "17.5%"],
          ["22", "12.6%"],
        ],
      ) +
        `<p>Two backs, on 21 or 22: more than 4 plays in 10.</p>${SOURCE_SUMER}`,
      "Now the Forty-Niners. SumerSports counted their personnel over eight hundred fifty-one plays, through week fifteen. Eleven personnel, one back and three receivers, was about thirty-four percent of plays. Twenty-one, with a fullback, was thirty-three percent. Twelve, with two tight ends, was seventeen and a half percent. Twenty-two, two backs and two tight ends, was twelve point six percent. Add the two groups with two backs, and you get more than four plays in ten. This offense does not live in one group. It switches between a light group and a heavy one, about equally.",
    ),
    example(
      "A fullback who catches",
      `<p>Kyle Juszczyk is the 49ers' fullback, so the code counts him as a back.</p>` +
        `<p><b>17 Dec, at the Chargers</b>: third quarter, first and goal at the 6. Brock Purdy throws to him for a touchdown.</p>` +
        `<p>A back who catches, with a linebacker to cover him, tilts toward the pass. A defense can answer with a defensive back: the 49ers' own nickel back is Upton Stout.</p>${SOURCE_PLAYS}`,
      "Here is a case. Kyle Yoos-check is the Forty-Niners' fullback, so the code counts him as a back. On the seventeenth of December, at the Chargers, in the third quarter, with first and goal at the six, Brock Purdy threw to him for a touchdown. A back who catches, with a linebacker to cover him, tilts the odds toward the pass. A defense can answer by putting a defensive back on the field instead. The Forty-Niners' own nickel back is Upton Stout, according to their depth chart.",
    ),
    example(
      "Watch for",
      env(
        "note",
        "In the next 49ers game, watch the huddle break. Count the backs, then the tight ends: that is the code. Then see which defenders run on. Five defensive backs is nickel.",
        { label: "Watch for" },
      ),
      "One thing to look for in the next Forty-Niners game. As the huddle breaks, count the backs first: running backs and the fullback. Then count the tight ends. Say the code to yourself. Then watch the other side, and see which defenders run on, and whether a linebacker comes off. If you count five defensive backs, that is nickel. You are reading the choices of both coaches, before the ball is even snapped.",
    ),

    questionSlide({
      id: "nfl2-name-the-code",
      heading: "Name the personnel",
      stem: "The 49ers break the huddle with a running back, a fullback, a tight end and two receivers. What personnel is that?",
      options: ["11", "12", "21", "22"],
      answer: 2,
      why: "The first digit counts the backs, the fullback too: 2. The second counts the tight ends: 1. The receivers are the rest of the 5: 2. So it is 21.",
      say: "The Forty-Niners break the huddle with a running back, a fullback, a tight end and two receivers. What personnel is that? Tap the answer you think is right.",
      teaches: heading("Rules", "The two-digit code"),
    }),
    questionSlide({
      id: "nfl2-back-out-wide",
      heading: "Out wide",
      figure: LINED_UP,
      stem: "The offense lines up like this, with one back behind the quarterback. What personnel is it?",
      options: ["10", "12", "11", "21"],
      answer: 1,
      why: "The code counts roster positions, not where players stand. The TE out wide is still a tight end: 1 back (RB), 2 tight ends (TE, TE) and 2 receivers (X, Z). That is 12.",
      say: "The offense lines up like the picture, with one back behind the quarterback. The labels are running back, tight end twice, X and Z. What personnel is it? Tap the answer you think is right.",
      teaches: heading("Rules", "The roster, not the spot"),
    }),
    questionSlide({
      id: "nfl2-which-defense",
      heading: "Which defense?",
      stem: "The offense is in 11 personnel. The defense lines up with four linemen, two linebackers, a corner on each of three receivers, and two safeties. What is that defense?",
      options: ["Nickel", "Base", "Dime"],
      answer: 0,
      why: "Three corners and two safeties are 5 defensive backs. Base has 4 and dime has 6, so this is nickel.",
      say: "The offense is in eleven personnel. The defense lines up with four linemen, two linebackers, a corner on each of three receivers, and two safeties. What is that defense? Tap the answer you think is right.",
      teaches: heading("Rules", "The defense answers"),
    }),
    questionSlide({
      id: "nfl2-heavy-against-light",
      heading: "Heavy against light",
      stem: "An offense sends out 21 personnel, and the defense answers with nickel: five defensive backs, two linebackers. What do the odds tilt toward?",
      options: [
        "The pass, because nickel covers it",
        "No tilt: personnel says nothing",
        "The run, for sure",
        "The run, a little more likely",
      ],
      answer: 3,
      why: "Two backs and a tight end are more blockers, and nickel has fewer big defenders near the line. That tilts the odds toward the run. It is a tendency, never a certainty.",
      say: "An offense sends out twenty-one personnel, and the defense answers with nickel: five defensive backs and two linebackers. What do the odds tilt toward? Tap the answer you think is right.",
      teaches: heading("Rules", "A tilt, not a rule"),
    }),
    questionSlide({
      id: "nfl2-back-who-catches",
      heading: "A back who catches",
      stem: "Kyle Juszczyk is the 49ers' fullback, and he catches passes. A linebacker has to cover him. What does that matchup tilt toward?",
      options: [
        "Neither: personnel changes nothing",
        "The run, because he is a blocker",
        "The pass",
      ],
      answer: 2,
      why: "A back who catches, against a linebacker, tilts the odds toward the pass. The code still counts him as a back, and it is still only a tendency.",
      say: "Kyle Yoos-check is the Forty-Niners' fullback, and he catches passes. A linebacker has to cover him. What does that matchup tilt toward? Tap the answer you think is right.",
      teaches: heading("Cases", "A fullback who catches"),
    }),
  ],
};

export default deck;
