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
import { fieldDiagram } from "./nfl/diagrams";
import {
  driveChart,
  roomStrips,
  scorePanel,
  type Snap,
} from "./nfl/drive-charts";
import { path } from "./nfl/offense-plays";

/**
 * Session 15 of the NFL course: situations, two minutes, the red zone and fourth down. Principle:
 * when the clock or the field gets short, the maths changes, and good calls follow the new maths.
 * Rules: what stops the clock, the two-minute and four-minute offenses, the red zone (less room,
 * and the throws that suit it), and fourth-down and score maths. Cases: 29 November, fourth and
 * goal at the 3 (what each choice leaves Seattle needing, with no verdict), 17 December, a drive
 * that stalled at the goal line and a late two-point try, and one thing to watch for. The concepts
 * are common football knowledge; the 2026 facts are from ESPN's public play-by-play, fetched
 * 19 December 2026, and ABC7 (5 Dec). This course has no fact ledger, as the person chose.
 */

const snap = (
  down: Snap["down"],
  gain: number,
  word: string,
  play: Snap["play"],
): Snap => ({ down, toGo: "goal", play, gain, word });

/** The last snaps of the 12-play drive of 17 Dec that ended in a field goal, from the Chargers' 7. */
const STALL = driveChart({
  start: 93,
  events: [
    snap(1, 0, "run, no gain", "run"),
    snap(2, 5, "scramble, 5", "pass"),
    snap(3, 0, "pass, incomplete", "pass"),
    { penalty: -5, word: "delay of game" },
  ],
  end: "field goal",
  endWord: "25 yards",
});

const deck: DeckSource = {
  id: "nfl-15-situations",
  version: 1,
  title: "Situations: two minutes, red zone, fourth down",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 15 of 16. When the clock or the field gets short, the maths changes, and good calls follow the new maths: the clock, the two-minute and four-minute offenses, the red zone, and fourth-down and two-point decisions. The 49ers facts are as of 18 December 2026.",
      "Welcome to session fifteen of sixteen, on situations: two minutes, the red zone and fourth down. So far every call has been a bet on the next down. Now the clock and the field get short, and the bet changes. The Forty-Niners facts are as of the eighteenth of December, twenty twenty-six. First the principle, then the rules, then the cases. Five questions close the session.",
    ),

    principle(
      "Yards are not everything",
      `<p>Early in a game, a coach counts yards.</p>` +
        `<p>Late in a half, or near the goal line, he counts other things: seconds, timeouts, and the points the other team will need.</p>` +
        `<p>A short gain that stops the clock can be worth more than a long one that does not.</p>`,
      "Early in a game, a coach counts yards. Down and distance, success rate, expected points: session one gave you those. Late in a half, or near the goal line, he counts other things. Seconds. Timeouts. The points the other team will need to catch up. And a short gain that stops the clock can be worth more than a long gain that keeps it running. The situation has changed what each play is worth, so the right call changes with it.",
    ),
    principle(
      "The maths changes",
      `<p>Two things can get short: the clock and the field.</p>` +
        `<p>With a short clock, time is a resource, like downs.</p>` +
        `<p>With a short field, the defense has less to cover, so other throws work.</p>` +
        `<p>${hl("When the clock or the field gets short, the maths changes. Good calls follow the new maths.")}</p>`,
      "Two things can get short. The clock, and the field. With a short clock, time is a resource, like downs and yards. The play with the best chance of gaining yards may not be the play that saves the most seconds. With a short field, the defense has less ground to cover behind it, so the throws that work are different ones. Here is the principle. When the clock or the field gets short, the maths changes. Good calls follow the new maths.",
    ),

    rule(
      "What stops the clock",
      figure(
        scorePanel({
          quarter: 2,
          clock: "2:00",
          teams: [
            { name: "US", score: 17, timeouts: 2 },
            { name: "THEM", score: 20, timeouts: 3 },
          ],
        }),
        1,
        "A made-up scoreboard, with timeouts left.",
      ) +
        `<p><b>It stops</b> on an incomplete pass, a timeout (three a half) and the two-minute warning. A <b>spike</b>, a throw into the ground, stops it and costs a down.</p>` +
        `<p><b>Out of bounds</b>: in the last two minutes of the first half and the last five minutes of the game, the clock stays stopped until the snap. At other times it restarts when the ball is set.</p>`,
      "What stops the clock? An incomplete pass. A timeout, and each team has three a half. The two-minute warning. A spike, where the quarterback throws the ball into the ground at once, stops the clock too, but it costs a down. A runner who goes out of bounds is a little more complicated. In the last two minutes of the first half and the last five minutes of the game, the clock stays stopped until the snap. At other times it restarts when the ball is set. A run or a catch that ends in bounds keeps it running.",
    ),
    rule(
      "The two-minute offense",
      figure(
        fieldDiagram({
          offense: "11",
          backfield: "shotgun",
          set: "2x2",
          room: 60,
          title: "to the sideline",
          arrows: [
            path(
              ["X"],
              [
                [30, -46],
                [8, -46],
              ],
              "the outside receiver on the left runs an out to the sideline",
            ),
            path(
              ["Z"],
              [
                [330, -46],
                [352, -46],
              ],
              "the outside receiver on the right runs an out to the sideline",
            ),
          ],
        }),
        2,
        "Two outs, one to each sideline.",
      ) +
        `<p><b>No huddle</b>: the offense lines up at once to save seconds.</p>` +
        `<p><b>Toward the sideline</b>: a catch out of bounds, or an incomplete pass, stops the clock.</p>` +
        `<p><b>The middle</b> only with time or a timeout to spare: a catch there keeps the clock running.</p>`,
      "The two-minute offense is built to save seconds. No huddle: the players line up as soon as the last play ends. The throws go toward the sideline, where a catch out of bounds, or a pass that falls incomplete, stops the clock. The middle of the field is for when there is time to spare, or a timeout in hand, because a catch there keeps the clock running and the offense must hurry to line up again. The picture shows two outs, one to each sideline.",
    ),
    rule(
      "The four-minute offense",
      `<p>The team that is ahead wants the opposite. It <b>runs</b>, stays in bounds, and uses the play clock to drain time.</p>` +
        table(
          1,
          "The same clock, two aims.",
          ["Team behind", "Team ahead"],
          [
            ["Wants more plays", "Wants fewer plays"],
            ["Passes to the sideline", "Runs, and stays in bounds"],
            ["Hurries: no huddle", "Snaps late on the play clock"],
          ],
        ),
      "The team that is ahead wants the opposite. Its four-minute offense runs the ball, stays in bounds, and uses the play clock, the forty seconds between plays, to drain time. Each play that keeps the clock moving is a play the other team does not get. A first down is worth even more, because it lets the offense start the count again. Notice that the same clock gives the two teams opposite aims. The team behind wants more plays, and the team ahead wants fewer.",
    ),
    rule(
      "Red zone: less room",
      figure(
        roomStrips([55, 92]),
        3,
        "A sketch: the same safety, with less room behind him.",
      ) +
        `<p>Inside the opponent's 20, the <b>red zone</b>, the end line is close.</p>` +
        `<p>There is no room behind the defense: deep zones become short ones, and the windows close.</p>`,
      "Inside the opponent's twenty, the red zone, the field itself helps the defense. Look at the picture. The same safety stands the same distance deep, but near the goal line there are only a few yards of room behind him before the end line. There is no deep space to attack. The deep zones that a defense covers from the fifty become short zones, and the windows between defenders close. So the offense needs throws that work in tight space.",
    ),
    rule(
      "Red zone throws",
      `<p><b>Quick throw</b>: the ball is out before the defense can close.</p>` +
        `<p><b>Fade</b>: a receiver runs to the corner, and the ball is lofted where only he can reach it.</p>` +
        `<p><b>Back-shoulder</b>: thrown behind the receiver, away from his defender; he turns back for it.</p>` +
        `<p><b>Rub</b>: two receivers cross close together and a man defender runs into traffic, like session 7's mesh. Blocking a defender before the ball is thrown is a foul.</p>`,
      "Four throws suit the red zone. The quick throw leaves the quarterback's hand before the defense can close. The fade sends a receiver toward the corner of the end zone, and the quarterback lofts the ball to a place where his receiver can reach it and the defender may not. The back-shoulder throw is placed behind the receiver, away from his defender, and he turns back to catch it. And the rub: two receivers cross close together, so a man defender runs into traffic, as in session seven's mesh. But blocking a defender before the ball is thrown is a foul.",
    ),
    rule(
      "Fourth down and the score",
      `<p><b>Fourth down</b>: compare what each choice does to the chance of winning: distance, spot, score, time.</p>` +
        `<p>One score adds at most 8: a touchdown and a two-point try.</p>` +
        table(
          2,
          "The fewest scores that tie.",
          ["Behind", "Scores to tie"],
          [
            ["3", "One: a field goal"],
            ["8", "One: a touchdown and the two"],
            ["16", "Two, both with the two"],
            ["17", "Three"],
          ],
        ),
      "Fourth down is the same kind of choice. A coach compares what each choice does to the chance of winning. The distance to go, the spot on the field, the score and the time left all go into it. The score also sets the target. One score adds at most eight points, a touchdown and a two-point try. So being behind by three needs one score, a field goal. Eight needs one, a touchdown and the two-point try. Sixteen needs two, both with two-point tries. And seventeen needs three scores.",
    ),

    example(
      "29 Nov: tied, fourth and goal",
      figure(
        scorePanel({
          quarter: 4,
          clock: "3:04",
          teams: [
            { name: "SF", score: 17 },
            { name: "SEA", score: 17 },
          ],
        }),
        4,
        "29 Nov, before the kick.",
      ) +
        `<p>Mac Jones's start. The 49ers drove 77 yards in 14 plays (7:05), then kicked a 22-yard field goal on fourth and goal at the 3: 20-17, the final score.</p>` +
        table(
          3,
          "What each choice leaves Seattle.",
          ["The 49ers", "Seattle needs"],
          [
            ["Kick, and make it", "A field goal"],
            ["Go, and score", "A touchdown and kick"],
            ["Go, and miss", "A score to win"],
          ],
        ),
      "On the twenty-ninth of November, Mac Jones started against Seattle. The game was tied seventeen all. The Forty-Niners drove seventy-seven yards in fourteen plays, and used seven minutes and five seconds. Then came fourth and goal at the Seattle three, with three minutes and four seconds left. They kicked a twenty-two yard field goal, and that made it twenty to seventeen, the final score. We will not say which choice was right. Look at the table instead: each choice leaves Seattle needing something different. That is the maths of the situation.",
    ),
    example(
      "17 Dec: ahead, then stalled",
      figure(STALL, 5, "The last snaps of the drive, from the Chargers' 7.") +
        `<p><b>17 Dec</b>, up 28-7 at the Chargers: a 6:46 drive stalled. A field goal.</p>` +
        `<p>The 49ers scored touchdowns on 81% of red zone trips in their first 11 games (ABC7, 5 Dec).</p>` +
        `<p>The Chargers then scored, in no huddle, and went for two down 18: 31-13 became 31-15.</p>`,
      "Now the seventeenth of December, at the Chargers, with the Forty-Niners ahead twenty-eight to seven. A twelve-play drive used six minutes and forty-six seconds of the fourth quarter. But inside the ten it stalled: a run for no gain, a scramble to the two, an incomplete pass, and a delay of game on fourth down that moved the ball back five yards. A field goal. A B C seven reported that the Forty-Niners scored touchdowns on eighty-one percent of red zone trips in their first eleven games. Then the Chargers went no huddle, scored, and went for two while down eighteen. It worked: thirty-one to fifteen.",
    ),
    example(
      "Watch for",
      env(
        "note",
        "At the two-minute warning in the next 49ers game, count each team's timeouts and guess the next three calls.",
        { label: "Watch for" },
      ),
      "One thing to look for in the next Forty-Niners game. When the two-minute warning comes at the end of a half, count each team's timeouts. Then guess the next three calls. Is the team that is behind throwing toward the sideline? Is the team that is ahead running and staying in bounds? You now know what the clock asks for.",
    ),

    questionSlide({
      id: "nfl15-spike",
      heading: "The spike",
      stem: "Ten seconds left and no timeouts. The quarterback takes the snap and spikes the ball. What does it cost?",
      options: ["A timeout", "A down", "Five yards"],
      answer: 1,
      why: "A spike stops the clock, but it counts as a play: the offense gives up a down.",
      say: "Ten seconds left and no timeouts. The quarterback takes the snap and spikes the ball. What does it cost? Tap the answer you think is right.",
      teaches: heading("Rules", "What stops the clock"),
    }),
    questionSlide({
      id: "nfl15-sideline",
      heading: "Save the seconds",
      stem: "An offense is behind by 4 with 1:30 left and no timeouts. Which play is most likely to stop the clock?",
      options: [
        "A run up the middle",
        "A catch over the middle, in bounds",
        "A catch out of bounds",
      ],
      answer: 2,
      why: "In the last two minutes of a half a catch out of bounds stops the clock until the snap. A run or a catch that stays in bounds keeps it running.",
      say: "An offense is behind by four with one minute and thirty seconds left and no timeouts. Which play is most likely to stop the clock? Tap the answer you think is right.",
      teaches: heading("Rules", "The two-minute offense"),
    }),
    questionSlide({
      id: "nfl15-short-field",
      heading: "A short field",
      stem: "The ball is at the opponent's 6. Compared with midfield, what does the short field take away from the offense?",
      options: ["Room behind the defense", "The run", "The sideline"],
      answer: 0,
      why: "Near the goal line there is little field behind the defense, so deep zones become short ones and the windows close. Quick throws, fades, back-shoulder throws and rubs suit that space.",
      say: "The ball is at the opponent's six. Compared with midfield, what does the short field take away from the offense? Tap the answer you think is right.",
      teaches: heading("Rules", "Red zone: less room"),
    }),
    questionSlide({
      id: "nfl15-eleven-behind",
      heading: "Behind by 11",
      figure: scorePanel({
        quarter: 4,
        clock: "4:10",
        teams: [
          { name: "US", score: 14, timeouts: 1 },
          { name: "THEM", score: 25, timeouts: 2 },
        ],
      }),
      stem: "US trail by 11, as the scoreboard shows. What is the fewest number of scores that ties the game?",
      options: ["One", "Two", "Three"],
      answer: 1,
      why: "One score adds at most 8, a touchdown and a two-point try, so 11 needs two. For example a touchdown with a two-point try, and a field goal.",
      say: "Look at the scoreboard. US trail by eleven. What is the fewest number of scores that ties the game? Tap the answer you think is right.",
      teaches: heading("Rules", "Fourth down and the score"),
    }),
    questionSlide({
      id: "nfl15-kick-leaves",
      heading: "What it leaves",
      stem: "Tied 24-24, fourth and goal at the 2, 1:30 left. A team kicks a field goal and makes it: 27-24. What does the other team need to tie?",
      options: ["A touchdown", "Two field goals", "A field goal"],
      answer: 2,
      why: "A field goal is worth 3, and the other team trails by 3. In the same way the 49ers' field goal on 29 Nov left Seattle needing a field goal to tie.",
      say: "Tied twenty-four all, fourth and goal at the two, with one minute and thirty seconds left. A team kicks a field goal and makes it, twenty-seven to twenty-four. What does the other team need to tie? Tap the answer you think is right.",
      teaches: heading("Cases", "29 Nov: tied, fourth and goal"),
    }),
  ],
};

export default deck;
