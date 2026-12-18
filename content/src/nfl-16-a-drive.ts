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
import { yardStrip } from "./nfl/diagrams";
import { driveChart, type DriveEvent, type Snap } from "./nfl/drive-charts";

/**
 * Session 16 of the NFL course, the last: a drive, read like a coach. Principle: put it together,
 * the situation, the personnel, the formation, the motion, the front and coverage, the call, the
 * read. Rules: a checklist for each snap, the success test and the next down, the look and the
 * shotgun tag, where to look on TV, and how to read a play-by-play line. Cases: the 49ers' first
 * drive of the third quarter on 17 December, snap by snap, with only what ESPN's play-by-play shows
 * and what a coach would look for; the questions use another drive (29 November, fourth quarter),
 * so they test the checklist on snaps the deck did not walk. The concepts are common football
 * knowledge; the 2026 facts are from ESPN's public play-by-play, fetched 19 December 2026. This
 * course has no fact ledger, as the person chose.
 */

const snap = (
  down: Snap["down"],
  toGo: Snap["toGo"],
  play: Snap["play"],
  gain: number,
  word: string,
): Snap => ({ down, toGo, play, gain, word });

/** The first drive of the third quarter, 17 Dec: from the own 29 to a touchdown, 7 snaps. */
const DRIVE: readonly DriveEvent[] = [
  snap(1, 10, "pass", 0, "pass, incomplete"),
  snap(2, 10, "pass", 11, "pass, 11"),
  snap(1, 10, "run", 0, "run, no gain"),
  snap(2, 10, "pass", 10, "scramble, 10"),
  snap(1, 10, "run", 2, "run, 2"),
  snap(2, 8, "pass", 42, "pass, 42"),
  snap(1, "goal", "pass", 6, "pass, 6"),
];
const FIELD = { start: 29, from: 20, to: 100 } as const;

const deck: DeckSource = {
  id: "nfl-16-a-drive",
  version: 1,
  title: "A drive, read like a coach",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 16 of 16. The last session puts it together: a checklist for each snap, where to look on TV, how to read a play-by-play line, and one 49ers drive read snap by snap. The 49ers facts are as of 18 December 2026.",
      "Welcome to session sixteen of sixteen, the last one. You have learned the situation, the personnel, the formation, the motion, the front and coverage, the call and the read, one at a time. Now we put them together on a real drive. The Forty-Niners facts are as of the eighteenth of December, twenty twenty-six. First the principle, then the rules, then the cases. Five questions close the session, and they use a different drive.",
    ),

    principle(
      "Seven looks, one snap",
      `<p>Every earlier session taught one look at a snap.</p>` +
        `<p>No single look decides what happens next. Each one narrows it.</p>` +
        `<p>A coach keeps adding them up until the snap tells him which answer it was.</p>`,
      "Every earlier session taught you one look at a snap. The situation. The personnel. The formation. The motion. The front and the coverage. The call. The read. No single look decides what will happen. Each one narrows it. A coach does not look at the formation and then forget it. He keeps adding. By the time the ball is snapped, he has a short list of what can happen, and the snap tells him which item on the list it was.",
    ),
    principle(
      "Put it together",
      `<p>Reading a game is mostly the order: the same looks, in the same order, on every snap.</p>` +
        `<p>${hl("Put it together: the situation, the personnel, the formation, the motion, the front and coverage, the call, the read.")}</p>` +
        `<p>Then check your guess against what happened.</p>`,
      "So the skill is not knowing more facts. It is the order. The same looks, in the same order, on every snap, until it is a habit. Here is the principle. Put it together: the situation, the personnel, the formation, the motion, the front and coverage, the call, the read. And then do the part that makes you better. Check your guess against what actually happened, and ask why you were right or wrong.",
    ),

    rule(
      "The checklist",
      steps([
        "The situation: down, distance, clock, and the zone (the red zone is inside the opponent's 20)",
        "Personnel, as the huddle breaks",
        "Formation and strength",
        "Motion",
        "The box and the deep safeties",
        "At the snap: run or pass, and the line's first step",
        "The quarterback's eyes",
      ]),
      "Here is the checklist, for every snap, in order. One: the situation. Down, distance and the clock, and the zone of the field. The red zone is inside the opponent's twenty. Two: the personnel, as the huddle breaks. Three: the formation and its strength. Four: motion. Five: the box and the deep safeties. Six: at the snap, is it a run or a pass, and what is the line's first step? Seven: the quarterback's eyes. Each step is one earlier session, in a clause.",
    ),
    rule(
      "Down and distance",
      `<p>A play <b>succeeds</b> with 40% of the yards needed on first down, 60% on second, and all of them on third and fourth.</p>` +
        `<p>The next down follows from the yards. First and 10, a loss of 3: second and 13.</p>` +
        `<p>Add the clock and the score (session 15), and you know what each team wants.</p>`,
      "The first look is the situation. Session one gave you the success test. A play succeeds if it gains forty percent of the yards needed on first down, sixty percent on second, and all of them on third and fourth. And the next down follows from the yards. Say it is first and ten, and the offense loses three. The next down is second and thirteen. Add the clock and the score from session fifteen, and you know what each team wants before anyone lines up.",
    ),
    rule(
      "The look and the tag",
      `<p>As the huddle breaks, count the backs and tight ends. Find the formation and its strength. Watch for motion.</p>` +
        `<p>A play-by-play shows none of that, only ESPN's <b>(Shotgun)</b> tag. No tag: not in shotgun, so under center or pistol.</p>` +
        `<p>By our count of ESPN's play-by-play in three games, the 49ers mostly ran when not in shotgun (about two thirds to three quarters) and mostly passed from it (three quarters to nine tenths). A defense charts that.</p>`,
      "Next, the look. As the huddle breaks, count the backs and tight ends: the personnel. Then find the formation and its strength, and watch for motion. A play-by-play shows none of that. It gives you one clue, ESPN's shotgun tag. No tag means not in shotgun, so under center or in the pistol. And by our count of ESPN's play-by-play in three games, the Forty-Niners mostly ran when they were not in shotgun, about two thirds to three quarters of the time, and mostly passed from it, three quarters to nine tenths. A defense charts exactly that.",
    ),
    rule(
      "Where to look on TV",
      `<p><b>Before the snap</b>: the safeties. One deep or two? Do they move?</p>` +
        `<p><b>At the snap</b>: the line. Run blocks fire forward; pass sets step back. Play action and an RPO fake either, so confirm with the ball.</p>` +
        `<p><b>Then</b> the ball.</p>` +
        `<p>The TV angle hides the deep players. The <b>All-22</b> film, the coaches' wide view, shows all 22.</p>`,
      "Where should you look on television? Before the snap, look at the safeties: one deep or two, and do they move? At the snap, look at the line. Run blocks fire forward, and pass sets step back. But play action and an R P O fake either one, so confirm with the ball. Then follow the ball. One warning. The broadcast angle hides the deep players. The All twenty-two film, the coaches' wide view, shows all twenty-two. If you ever see it, the safeties are finally in the picture.",
    ),
    rule(
      "Reading a line",
      env(
        "note",
        "(Shotgun) B.Purdy pass deep left to M.Evans to LAC 6 for 42 yards (C.Hart).",
        { label: "A real line" },
      ) +
        `<p><b>(Shotgun)</b>: ESPN's tag.</p>` +
        `<p><b>Deep left</b>: how far past the line, then where. Short is about 15 yards or less.</p>` +
        `<p><b>LAC 6, 42 yards</b>: the spot and the gain.</p>` +
        `<p><b>(C.Hart)</b>: the tackler, in parentheses.</p>`,
      "Now the line itself. Here is a real one from the drive we will read. Shotgun, in brackets, is ESPN's tag. Brock Purdy, pass deep left, to Mike Evans. Deep or short is how far past the line the ball was thrown, and short is about fifteen yards or less. Then the direction: left, middle or right. Then the spot, the Chargers' six, and the gain, forty-two yards. The name in parentheses is the tackler.",
    ),
    rule(
      "Brackets and scrambles",
      env(
        "note",
        "(Shotgun) B.Purdy pass incomplete short right to J.Watkins [A.Smith].",
        { label: "A real line" },
      ) +
        `<p>A name in <b>[square brackets]</b> is the defender on the pass.</p>` +
        `<p>A <b>scramble</b>: the quarterback leaves the pocket and runs on a pass play, usually because no one is open.</p>` +
        `<p>The line says <b>what</b> happened. <b>Why</b> is the checklist.</p>`,
      "Two more marks. A name in square brackets is the defender on the pass, as in this incomplete pass to J. Watkins, with A. Smith in brackets. And a scramble is a quarterback run on a pass play, usually because no one was open. A line tells you what happened. Why it happened is the coach's part, and that is the checklist.",
    ),

    example(
      "The drive, snaps 1 to 4",
      figure(
        driveChart({ start: 29, from: 20, to: 60, events: DRIVE.slice(0, 4) }),
        1,
        "The first four snaps. Blue passes, black runs.",
      ) +
        `<p><b>17 Dec</b>, third quarter, up 21-7. A kickoff return put the 49ers at their own 29.</p>` +
        `<p><b>1</b> Shotgun, deep right to Keenan Allen, incomplete; <b>2</b> shotgun, short middle to Mike Evans, 11 yards; <b>3</b> no tag, McCaffrey right tackle, no gain; <b>4</b> shotgun, Purdy scrambles left, 10 yards.</p>`,
      "The seventeenth of December, third quarter, the Forty-Niners ahead twenty-one to seven. The kickoff return puts them at their own twenty-nine. One: first and ten, shotgun, by ESPN's tag. Brock Purdy's deep pass right, to Keenan Allen, is incomplete. A coach checks the safeties before the snap. Two: second and ten. A short pass over the middle to Mike Evans gains eleven. That passes the sixty percent test. Three: first and ten at the forty, no shotgun tag. Christian McCaffrey runs right for no gain. A coach counts the box. Four: second and ten, shotgun, and Purdy scrambles left for ten yards, out of bounds at the fifty.",
    ),
    example(
      "The drive, snaps 5 to 7",
      figure(
        driveChart({ ...FIELD, events: DRIVE, end: "touchdown" }),
        2,
        "Seven snaps, 71 yards, 3:27 (ESPN): 21-7 to 28-7.",
      ) +
        `<p><b>5</b> No tag, McCaffrey right guard, 2 yards; <b>6</b> shotgun, deep left to Mike Evans, 42 yards; <b>7</b> no tag, first and goal at the 6, short middle to Kyle Juszczyk, touchdown (session 2 met it).</p>`,
      "Five: first and ten at the fifty, no shotgun tag. McCaffrey runs at the right guard for two yards. That misses the forty percent test, which needs four. Six: second and eight, shotgun. Purdy throws deep left to Mike Evans for forty-two yards, to the Chargers' six. A coach looks at the safeties before the snap and asks if the deep man was beaten. Seven: first and goal at the six, no shotgun tag. A short pass over the middle to Kyle Yoos-check, the fullback, is a touchdown. Session two met it. It is the one pass without the shotgun tag on this drive.",
    ),
    example(
      "Watch for",
      env(
        "note",
        "Pick one drive in the next 49ers game and run the checklist on every snap. Then look at what the line and the safeties told you.",
        { label: "Watch for" },
      ),
      "One thing to look for in the next Forty-Niners game. Pick one drive, and run the checklist on every snap. The situation, the personnel, the formation, the motion, the box and the safeties, the line at the snap, and the quarterback's eyes. You will miss some of it at first. Keep the order, and each drive you read will be easier than the last. That is how you watch football like a coach. Enjoy the next season.",
    ),

    questionSlide({
      id: "nfl16-success",
      heading: "First and 10",
      figure: yardStrip({ from: 60, to: 100, los: 77, toGo: 10 }),
      stem: "29 Nov, fourth quarter. First and 10 at the Seattle 23. The 49ers pass short right to Deebo Samuel for 9 yards. Was it a success?",
      options: [
        "Yes: it needed only 4 yards",
        "No: it did not get a first down",
        "No: it was not a touchdown",
      ],
      answer: 0,
      why: "A play succeeds on first down with 40% of the yards needed: 4 of 10. Nine yards is more than that, even though it is not a first down.",
      say: "Look at the picture. Twenty-ninth of November, fourth quarter. First and ten at the Seattle twenty-three. The Forty-Niners pass short right to Deebo Samuel for nine yards. Was it a success? Tap the answer you think is right.",
      teaches: heading("Rules", "Down and distance"),
    }),
    questionSlide({
      id: "nfl16-no-tag",
      heading: "No tag",
      figure: yardStrip({ from: 70, to: 100, los: 86, toGo: 1 }),
      stem: "Second and 1 at the Seattle 14. ESPN's line for the snap has no (Shotgun) tag. By the tendency, what would a defense that charts the 49ers expect?",
      options: ["A pass", "A run", "A kick"],
      answer: 1,
      why: "In three 2026 games, by our count of ESPN's play-by-play, the 49ers mostly ran when not in shotgun. (On this snap Mac Jones ran up the middle for 1 yard.)",
      say: "Look at the picture. Second and one at the Seattle fourteen. ESPN's line for the snap has no shotgun tag. By the tendency, what would a defense that charts the Forty-Niners expect? Tap the answer you think is right.",
      teaches: heading("Rules", "The look and the tag"),
    }),
    questionSlide({
      id: "nfl16-zone",
      heading: "The zone",
      figure: yardStrip({ from: 70, to: 100, los: 87, toGo: 10 }),
      stem: "First and 10 at the Seattle 13. Which zone of the field is that?",
      options: ["Open field", "Backed up", "Red zone"],
      answer: 2,
      why: "The red zone is inside the opponent's 20. Backed up is inside your own 10, and open field is the stretch in between.",
      say: "Look at the picture. First and ten at the Seattle thirteen. Which zone of the field is that? Tap the answer you think is right.",
      teaches: heading("Rules", "The checklist"),
    }),
    questionSlide({
      id: "nfl16-next-down",
      heading: "A loss",
      figure: yardStrip({ from: 80, to: 100, los: 95, toGo: 2 }),
      stem: "Second and 2 at the Seattle 5. Kaelon Black runs left for a loss of 4. What is the next down?",
      options: ["Third and 2", "Third and 6", "First and 10"],
      answer: 1,
      why: "The next down follows from the yards: 2 to go, plus 4 lost, is 6. The ball is now at the Seattle 9.",
      say: "Look at the picture. Second and two at the Seattle five. Kaelon Black runs left for a loss of four. What is the next down? Tap the answer you think is right.",
      teaches: heading("Rules", "Down and distance"),
    }),
    questionSlide({
      id: "nfl16-bracket",
      heading: "In brackets",
      figure: yardStrip({ from: 80, to: 100, los: 91, toGo: 6 }),
      stem: "ESPN's line ends: pass short right to C. McCaffrey for 9 yards, TOUCHDOWN [D.Hall]. Who is D.Hall?",
      options: ["The tackler", "The kicker", "The defender on the pass"],
      answer: 2,
      why: "A name in square brackets is the defender on the pass. A tackler is named in parentheses, and a touchdown has none.",
      say: "Look at the picture. ESPN's line ends: pass short right to C. McCaffrey for nine yards, touchdown, and then D. Hall in square brackets. Who is D. Hall? Tap the answer you think is right.",
      teaches: heading("Rules", "Brackets and scrambles"),
    }),
  ],
};

export default deck;
