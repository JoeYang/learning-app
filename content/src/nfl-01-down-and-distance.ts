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
import { fieldDiagram, yardStrip } from "./nfl/diagrams";

/**
 * Session 1 of the NFL course: down, distance and the scoreboard. Principle: the offense has four
 * downs to gain 10 yards, so every call is a bet on the next down, and the situation narrows the
 * call before anyone lines up. Rules: standard and passing downs (one common definition), success
 * rate, expected points and EPA, and the field zones. Cases: a third and 4 that was converted with
 * yards to spare, a drawn third and long, and one thing to watch for. The concepts are common
 * football knowledge; the one 2026 fact is from a research note of 18 December 2026. This course
 * has no fact ledger, as the person chose.
 */

const SOURCE_PLAYS = `<span class="small">ESPN play-by-play, 17 Dec</span>`;

const deck: DeckSource = {
  id: "nfl-01-down-and-distance",
  version: 1,
  title: "Down, distance and the scoreboard",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 1 of 16. The offense has four downs to gain 10 yards, so every call is a bet on the next down: down and distance, success rate, expected points and the field zones. The 49ers facts are as of 18 December 2026.",
      "Welcome to session one of sixteen, on down, distance and the scoreboard. Every play in football is called inside a situation: which down it is, how far there is to go, and where the ball is on the field. This session teaches you to read that situation, with the Forty-Niners as our example. The Forty-Niners facts are as of the eighteenth of December, twenty twenty-six. First the principle, then the rules, then the cases. Five questions close the session.",
    ),

    principle(
      "Four downs, ten yards",
      `<p>The offense has <b>four downs</b> to gain <b>10 yards</b>.</p>` +
        `<p>Gain them, and the count starts again with a new first down. Fail by the fourth down, and the other team takes the ball.</p>` +
        `<p>The yards still to go are the <b>distance</b>: third and 4 is third down, 4 yards to go.</p>`,
      "Here is the idea behind this session. The offense has four tries, called downs, to gain ten yards. If it gains them, the count starts again with a fresh first down. If it fails by the end of the fourth down, the other team takes the ball. So a coach always carries two numbers: which down it is, and how many yards are still needed. We say them together. Third and four means third down, with four yards to go. Those two numbers frame every call.",
    ),
    principle(
      "Every call is a bet",
      `<p>A play call is a bet on the next down.</p>` +
        `<p>Run now, and the next down may be short or long. Pass now, and a miss makes the next down harder.</p>` +
        `<p>${hl("Every call is a bet on the next down, and the situation narrows the call before anyone lines up.")}</p>` +
        `<p class="small">The situation: down, distance, spot on the field, score and clock.</p>`,
      "So here is the principle. A play call is a bet on the next down. Run now, and you may leave a short distance for the next down, or a long one. Pass now, and an incomplete pass leaves the next down harder. The bet is never made in a vacuum. The down, the distance, the spot on the field, the score and the clock all narrow the choices before anyone lines up. Every call is a bet on the next down, and the situation narrows the call before anyone lines up.",
    ),

    rule(
      "Standard and passing downs",
      table(
        1,
        "Passing downs, by one common definition.",
        ["Down", "A passing down when"],
        [
          ["First", "never"],
          ["Second", "8 or more yards to go"],
          ["Third, fourth", "5 or more yards to go"],
        ],
      ) +
        `<p>Every other down is a <b>standard down</b>. On a passing down, the odds tilt toward a pass.</p>`,
      "Coaches sort downs into two kinds. By one common definition, a passing down is second down with eight or more yards to go, or third or fourth down with five or more. Every other down is a standard down. Teams differ a little on the exact cut. The point is the tendency: on a passing down the offense usually needs more yards than a run is likely to give, so the odds tilt toward a pass. On a standard down, the offense can choose either, and the defense has to respect both.",
    ),
    rule(
      "Success rate",
      figure(
        yardStrip({
          from: 20,
          to: 40,
          los: 25,
          toGo: 10,
          marks: [{ yard: 29, label: "success: 4 yards" }],
        }),
        1,
        "First and 10 at the own 25. A sketch.",
      ) +
        `<p>A play <b>succeeds</b> if it gains <b>40%</b> of the yards needed on first down, <b>60%</b> on second, and <b>all</b> of them on third and fourth.</p>`,
      "A down is not a simple pass or fail, so analysts use a measure called success rate. A play is a success if it gains forty percent of the yards needed on first down, sixty percent on second down, and all of them on third and fourth. On first and ten, that is four yards, as in the picture. A four yard gain keeps the next down manageable. A play that gains two has not lost anything yet, but it has not helped. Success rate counts how often an offense stays on schedule.",
    ),
    rule(
      "Expected points and EPA",
      `<p><b>Expected points</b>: the average value of the next score in the game, for either team, from this down, distance and spot.</p>` +
        `<p>It can be negative: deep in your own end, the next score may well be the other team's.</p>` +
        `<p><b>EPA</b> is expected points after a play, minus before it. A play can have negative EPA.</p>` +
        `<p class="small">Say 1.0 before and 1.6 after: EPA is plus 0.6.</p>`,
      "Success rate asks whether a play kept the offense on schedule. Expected points asks how much a play was worth. Expected points is the average value of the next score in the game, for either team, from this down, distance and spot on the field. It can be negative: deep in your own end, the next score may well belong to the other team. E P A is expected points after a play, minus expected points before it. Say the expected points were one point before a play and one point six after. The E P A is plus point six. A sack, say, can have a negative E P A.",
    ),
    rule(
      "Field zones",
      figure(
        yardStrip({ from: 0, to: 100, zones: true }),
        2,
        "The whole field, the offense driving right.",
      ) +
        `<p>Commonly: <b>backed up</b>, inside your own 10; <b>red zone</b>, inside the opponent's 20; <b>goal line</b>, inside the opponent's 5 or so.</p>` +
        `<p>The shorter the field, the fewer places a pass can go.</p>`,
      "The spot on the field matters as much as the down. Commonly, a team is backed up when it is inside its own ten yard line: a mistake there is expensive. The red zone is inside the opponent's twenty, where the field is short and scoring is close. The goal line is inside the opponent's five yard line or so, where the whole field is a few yards deep. In between is open field. The shorter the field, the fewer places a pass can go, and the less room the defense has to cover.",
    ),

    example(
      "Third and 4 at the 45",
      figure(
        yardStrip({
          from: 35,
          to: 80,
          los: 45,
          toGo: 4,
          marks: [{ yard: 74, label: "29 yards", arrow: true }],
        }),
        3,
        "Third and 4 at the 49ers' 45, to scale.",
      ) +
        `<p><b>17 Dec, at the Chargers</b>, second quarter. Brock Purdy to Deebo Samuel: 29 yards.</p>` +
        `<p>By the common definition, third and 4 is a standard down. A standard third down converted, with 25 yards to spare.</p>${SOURCE_PLAYS}`,
      "Here are the Forty-Niners on the seventeenth of December, at the Chargers. Second quarter, third down, four yards to go, at the Forty-Niners' own forty-five. By the common definition, that is a standard down, because it is fewer than five yards. Success here means all four yards. Brock Purdy threw to Deebo Samuel for twenty nine yards. The offense needed four and got twenty nine, so the play was a success with twenty five yards to spare, and the ball crossed into the Chargers' end.",
    ),
    example(
      "A third and long",
      figure(
        fieldDiagram({ offense: "11", defense: "dime", title: "3rd and 9" }),
        4,
        "11 against dime, a drawn example.",
      ) +
        `<p>Suppose it is third and 9: a passing down.</p>` +
        `<p>The defense expects a pass. It takes a linebacker off and puts a <b>sixth defensive back</b> on: a dime.</p>` +
        `<p class="small">Our drawing, not a 49ers play.</p>`,
      "Now a case we draw ourselves, so treat it as a supposition and not as a Forty-Niners play. Suppose it is third down with nine yards to go. That is a passing down. The defense expects a pass, so it takes a linebacker off the field and puts a sixth defensive back on. That is the dime you met in session two. Notice what happened before the snap: the down and distance narrowed the call for both sides. The offense will probably throw, and the defense has dressed to cover it.",
    ),
    example(
      "Watch for",
      env(
        "note",
        "In the next 49ers game, before each snap, say the down and distance aloud and guess run or pass. Then see what they call.",
        { label: "Watch for" },
      ),
      "One thing to look for in the next Forty-Niners game. Before each snap, say the down and distance aloud, and guess: run or pass? Use what you learned. Second and eight or third and six leans toward a pass. First and ten could be either. Then see what they call. You are reading the situation the way a coach does, before anyone lines up.",
    ),

    questionSlide({
      id: "nfl1-was-it-a-success",
      heading: "Was it a success?",
      figure: yardStrip({
        from: 20,
        to: 45,
        los: 28,
        toGo: 10,
        marks: [{ yard: 33, label: "gained 5" }],
      }),
      stem: "It is second and 10, and the offense gains 5 yards. Was the play a success?",
      options: [
        "Yes: 5 is half of 10",
        "No: it needed 6 yards",
        "No: it needed all 10 yards",
        "Yes: any gain is a success",
      ],
      answer: 1,
      why: "On second down a play must gain 60 percent of the yards needed: 6 of the 10. Five falls one short. On third or fourth down it would need all 10.",
      say: "It is second and ten, and the offense gains five yards. Was the play a success? Tap the answer you think is right.",
      teaches: heading("Rules", "Success rate"),
    }),
    questionSlide({
      id: "nfl1-passing-down",
      heading: "What kind of down?",
      stem: "It is third and 6 at midfield. By the common definition, what kind of down is it?",
      options: [
        "A passing down",
        "A standard down",
        "Neither: it depends on the score",
      ],
      answer: 0,
      why: "On third and fourth down, 5 or more yards to go is a passing down. Third and 6 is one. It is a definition of the down and distance only, and the score does not change it.",
      say: "It is third and six at midfield. By the common definition, what kind of down is it? Tap the answer you think is right.",
      teaches: heading("Rules", "Standard and passing downs"),
    }),
    questionSlide({
      id: "nfl1-field-zone",
      heading: "Which zone?",
      figure: yardStrip({ from: 60, to: 100, los: 88, toGo: 10 }),
      stem: "The ball is on the opponent's 12. Which zone is that?",
      options: ["Open field", "Backed up", "Red zone", "Goal line"],
      answer: 2,
      why: "The red zone is inside the opponent's 20. The 12 is inside it, but not inside the 5 or so that is the goal line.",
      say: "The ball is on the opponent's twelve yard line. Which zone is that? Tap the answer you think is right.",
      teaches: heading("Rules", "Field zones"),
    }),
    questionSlide({
      id: "nfl1-epa-sign",
      heading: "The EPA of a play",
      stem: "Before a play the offense's expected points are 2.0. After it they are 1.4. What is the EPA?",
      options: [
        "Plus 0.6",
        "Plus 1.4",
        "Zero, as the score did not change",
        "Minus 0.6",
      ],
      answer: 3,
      why: "EPA is expected points after the play minus before it: 1.4 minus 2.0 is minus 0.6. The play cost the offense, even with no change on the scoreboard.",
      say: "Before a play the offense's expected points are two point zero. After it they are one point four. What is the E P A? Tap the answer you think is right.",
      teaches: heading("Rules", "Expected points and EPA"),
    }),
    questionSlide({
      id: "nfl1-narrow-the-call",
      heading: "The situation",
      stem: "It is third and 15. Before anyone lines up, what has the situation done?",
      options: [
        "A short run rarely gains 15: a pass is the bet",
        "Nothing: any play is as likely as another",
        "The rules say a team must pass on third",
        "The defense picks the offense's play",
      ],
      answer: 0,
      why: "The situation narrows the call. Fifteen yards is more than a run usually gains, so the bet leans toward a pass. It is a tendency, not a rule, and the offense can still run.",
      say: "It is third and fifteen. Before anyone lines up, what has the situation done? Tap the answer you think is right.",
      teaches: heading("Principle", "Every call is a bet"),
    }),
  ],
};

export default deck;
