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
import { fieldDiagram, lookFormation, yardStrip } from "./nfl/diagrams";
import { coverageShell, defenseDiagram } from "./nfl/defense-plays";
import { path } from "./nfl/offense-plays";
import { dropStrip } from "./nfl/qb-reads";

/**
 * Session 12 of the NFL course: the quarterback after the snap. Principle: a pass play gives the
 * quarterback an order to look in, timed by his feet: when his back foot hits at the end of the
 * drop, the ball comes out, or his eyes move on to the next read. Rules: the progression and the
 * check-down, the drop and the feet, anticipation and the eyes, the throwaway and intentional
 * grounding, and the scramble drill. Cases: a short pass to McCaffrey that went 50 yards (17
 * December), a throwaway that went wrong at Atlanta (25 October), and one thing to watch for. The
 * concepts are common football knowledge; the 2026 facts are from ESPN's play-by-play, copied by
 * script, and ABC7. ESPN gives no personnel, route or read, so none is claimed. This course has
 * no fact ledger, as the person chose.
 */

/** The four reads of the teaching figure, from the deepest on the right across to the left. */
const PROGRESSION = fieldDiagram({
  backfield: "shotgun",
  set: "2x2",
  arrows: [
    path(
      ["Z"],
      [
        [330, -30],
        [300, -86],
      ],
      "the receiver on the right runs a deep post: the first read",
      { label: "1" },
    ),
    path(
      ["TE"],
      [
        [268, -20],
        [268, -70],
        [170, -70],
      ],
      "the tight end runs a deep cross: the second read",
      { label: "2" },
    ),
    path(
      ["slot"],
      [
        [78, -34],
        [40, -34],
      ],
      "the slot receiver on the left runs an out: the third read",
      { label: "3" },
    ),
    path(
      ["RB"],
      [
        [262, 64],
        [314, 62],
      ],
      "the back runs to the flat: the check-down, C",
      { label: "C" },
    ),
  ],
});

/** The eyes: a single deep safety, the quarterback looks left, and the ball goes right. */
const EYES = defenseDiagram({
  offense: lookFormation({ backfield: "shotgun", set: "2x2" }),
  defense: coverageShell("1").defense,
  title: "look left, throw right",
  paths: [
    {
      kind: "move",
      who: "S",
      near: 180,
      via: [[136, -84]],
      note: "the quarterback stares to the left, and the deep safety slides left after his eyes",
    },
    {
      kind: "route",
      who: "Z",
      via: [
        [346, -18],
        [346, -50],
        [310, -70],
      ],
      note: "the ball goes right, to a deep post, where the safety was",
    },
  ],
});

/** A question picture: three reads and a check-down from other routes, under center, trips to the right. */
const READS_TRIPS = fieldDiagram({
  backfield: "under",
  set: "3x1",
  arrows: [
    path(
      ["X"],
      [
        [330, -50],
        [296, -92],
      ],
      "the outside receiver on the right runs a post: read 1",
      { label: "1" },
    ),
    path(
      ["slot", 258],
      [
        [258, -46],
        [205, -46],
      ],
      "the inside receiver runs a dig: read 2",
      { label: "2" },
    ),
    path(
      ["TE"],
      [
        [108, -40],
        [144, -62],
      ],
      "the tight end on the left runs a slant up the field: read 3",
      { label: "3" },
    ),
    path(
      ["RB"],
      [
        [130, 70],
        [78, 58],
      ],
      "the back swings to the left, a short pass: the check-down, C",
      { label: "C" },
    ),
  ],
});

const deck: DeckSource = {
  id: "nfl-12-qb-after-the-snap",
  version: 1,
  title: "The quarterback after the snap",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 12 of 16. After the snap the quarterback reads in an order, timed by his feet: the progression, the drop, anticipation, his eyes, and what to do when nothing is open. The 49ers facts are as of 18 December 2026.",
      "Welcome to session twelve of sixteen, on the quarterback after the snap. Session eleven was about what he reads before the snap. This session is about what he does once the ball is in his hands: the order he looks in, how his feet time it, and what he does when nothing is open. The Forty-Niners facts are as of the eighteenth of December, twenty twenty-six. First the principle, then the rules, then the cases. Five questions close the session.",
    ),

    principle(
      "An order to look in",
      `<p>A pass play is not a guess about where to throw.</p>` +
        `<p>It gives the quarterback an <b>order to look in</b>: the first read, the second, the third.</p>` +
        `<p>If none is open, there is a short one underneath: the <b>check-down</b>.</p>`,
      "A pass play is not a guess about where to throw. Every pass play gives the quarterback an order to look in. His first read, then his second, then his third. And if none of them is open, there is a short one underneath, called the check-down. He is not choosing a target afresh on every play. He is working down a list that the play gave him.",
    ),
    principle(
      "Timed by his feet",
      `<p>The order is timed. At the end of his drop, his back foot hits the ground.</p>` +
        `<p>That is the moment: the ball comes out, or his eyes move on to the next read.</p>` +
        `<p>${hl("A pass play gives the quarterback an order to look in, timed by his feet: when his back foot hits at the end of the drop, the ball comes out, or his eyes move on to the next read.")}</p>`,
      "The list is also timed, and the timer is his feet. At the end of his drop, his back foot hits the ground. That is the moment. Either the ball comes out, or his eyes move on to the next read. He does not wait for a receiver to come open, because the rush is not waiting. Here is the principle. A pass play gives the quarterback an order to look in, timed by his feet: when his back foot hits at the end of the drop, the ball comes out, or his eyes move on to the next read.",
    ),

    rule(
      "The progression",
      figure(PROGRESSION, 1, "Three reads, then the check-down: 1, 2, 3, C.") +
        `<p>First, second and third read, then the <b>check-down</b>: the short one, often the back.</p>` +
        `<p>Or he reads one defender, the target of session 7, and throws off what he does.</p>`,
      "The order is called the progression. In the picture, one, two and three are the three reads, and C is the check-down. He looks at the first. If it is covered, his eyes go to the second, and then to the third. If all three are covered, he throws the check-down, a short pass, often to the running back, which is there so that the play never ends with nothing. There is a second way to read. Instead of going from receiver to receiver, he picks one defender, the target of a concept from session seven, and throws off what that defender does. The numbers in the picture are ours. Teams number their reads in different ways.",
    ),
    rule(
      "The drop and the feet",
      figure(
        dropStrip(["3-step", "5-step", "7-step", "shotgun"]),
        2,
        "Three, five and seven steps, and the shotgun.",
      ) +
        `<p>Under center he drops <b>three, five or seven</b> steps. From the shotgun he starts deeper, so he takes fewer.</p>` +
        `<p>On the last step the back foot hits: <b>throw</b>, or <b>hitch up</b> and go to the next read.</p>`,
      "Now the feet. Under center a quarterback drops back three, five or seven steps, shown in the picture, and the longer the drop, the deeper the routes he is waiting for. From the shotgun he starts deeper, about where a short drop ends, so a step or two is enough. The last step is the one that matters. When the back foot hits, he throws, or he hitches up, a small hop forward, and goes to the next read. These are rough guides and not a stopwatch rule, but most throws come out in under three seconds.",
    ),
    rule(
      "Anticipation and the eyes",
      figure(
        EYES,
        3,
        "He looks left, the safety slides left, the ball goes right.",
      ) +
        `<p><b>Anticipation</b>: he throws before the receiver breaks, so the ball arrives as he turns.</p>` +
        `<p><b>The eyes move defenders</b>: look the middle safety one way, then throw the other.</p>`,
      "Two skills that make the order work. The first is anticipation. A quarterback who waits until the receiver has turned is late, because the defender is already there. So he throws before the receiver breaks, and the ball arrives just as the receiver turns. The second is the eyes. Defenders watch the quarterback. In the picture the deep safety stands in the middle of the field. The quarterback stares to the left, the safety slides left with his eyes, and the ball goes right, to the deep post, where the safety was.",
    ),
    rule(
      "Nothing open",
      `<p>First the <b>check-down</b>. If that is gone too, a <b>throwaway</b>: the ball goes where only the sideline or the stands can catch it.</p>` +
        `<p>Under pressure, inside the tackle box, a throw with no eligible receiver nearby is <b>intentional grounding</b>.</p>` +
        `<p>Outside the tackle box, a throw that reaches the line of scrimmage is legal.</p>`,
      "What if nothing is open? First, the check-down. If that is gone too, he throws the ball away. A throwaway goes where only the sideline or the stands can catch it, so the worst case is an incomplete pass, and a down is lost, not the ball. There is one rule to know. Under pressure, inside the tackle box, a throw with no eligible receiver nearby is intentional grounding, a penalty. Outside the tackle box, a throw that reaches the line of scrimmage is legal. That is why quarterbacks roll out of the pocket when they want the throwaway.",
    ),
    rule(
      "The scramble drill",
      `<p>When the play breaks down and the quarterback runs, the receivers change what they do.</p>` +
        `<p>A common rule: break toward <b>open grass</b>, and keep going.</p>` +
        `<p class="small">Teams' rules differ.</p>`,
      "One more piece. When a play breaks down and the quarterback has to run, his receivers stop running their routes. They run the scramble drill. A common rule is to break toward open grass, away from the defender who is covering them, and keep going, so that the quarterback has something to throw to while he moves. Teams' rules differ, so this is the common version. It is why you sometimes see receivers turn and run back across the field at the end of a long play.",
    ),

    example(
      "A short pass, fifty yards",
      figure(
        yardStrip({
          from: 40,
          to: 100,
          los: 50,
          toGo: 16,
          marks: [{ yard: 100, label: "touchdown", arrow: true }],
        }),
        4,
        "From midfield to the end zone.",
      ) +
        `<p>17 Dec at the Chargers, second and 16 at midfield, shotgun by ESPN's tag: Purdy to Christian McCaffrey, short right, <b>50 yards, touchdown</b>.</p>` +
        `<p>ESPN calls it short, a throw of about 15 yards or less, so most of the 50 yards came after the catch.</p>` +
        `<p>Which read it was is not on record here. The point: a short ball to a runner in space is not giving up.</p>`,
      "Now the Forty-Niners. On the seventeenth of December at the Chargers, in the first quarter, it was second and sixteen at midfield, and the Forty-Niners were in the shotgun, by ESPN's tag. Brock Purdy threw a short pass to the right to Christian McCaffrey. It went for fifty yards and a touchdown. ESPN calls it a short pass, a throw of about fifteen yards or less, so most of those fifty yards came after the catch. Which read it was is not on record here, so we will not call it a check-down. The point is general. A short ball to a runner in space is not giving up. It is a throw that can win the whole drive.",
    ),
    example(
      "A throwaway that went wrong",
      figure(
        yardStrip({
          from: 60,
          to: 100,
          los: 75,
          marks: [{ yard: 90, label: "intercepted", arrow: true }],
        }),
        5,
        "The 25 to the 10.",
      ) +
        `<p>25 Oct at Atlanta, first drive of the second half: second and 14 at the Falcons' 25.</p>` +
        `<p>A pass short right was intercepted at the 10. ABC7 called it a throwaway that went wrong; ESPN lists a pass intended for J. Cowing.</p>` +
        `<p>The lesson: a throwaway goes where only the sideline or the stands can catch it. An incomplete pass there still keeps a field goal try.</p>`,
      "A case that went the other way. On the twenty-fifth of October at Atlanta, on the Forty-Niners' first drive of the second half, it was second and fourteen at the Falcons' twenty-five, after a pass that lost four yards. A pass short to the right was intercepted at the ten. ABC7 called it a throwaway that went wrong, and ESPN lists the pass as intended for J. Cowing. The lesson is about where a throwaway must go. It goes where only the sideline or the stands can catch it. Done that way, an incomplete pass still leaves the offense a field goal try. Done badly, it hands the ball over.",
    ),
    example(
      "Watch for",
      env(
        "note",
        "On a pass in the next 49ers game, count from the snap to the throw. Does the ball come out as the quarterback's back foot hits?",
        { label: "Watch for" },
      ),
      "One thing to look for in the next Forty-Niners game. On a pass play, count out loud from the snap to the throw: one thousand one, one thousand two. Most throws come out in under three seconds. Then watch the quarterback's feet. Does the ball come out as his back foot hits at the end of the drop? Or does he hitch, a little hop, and move his eyes to the next read? Either is the principle at work.",
    ),

    questionSlide({
      id: "nfl12-back-foot",
      heading: "The back foot hits",
      stem: "A quarterback finishes his drop, and his back foot hits. What does he do?",
      options: [
        "Waits for a receiver to come fully open",
        "Throws, or hitches up to the next read",
        "Drops back another three or four steps",
      ],
      answer: 1,
      why: "The back foot hitting is the moment: either the ball comes out, or he hitches up and his eyes move on to the next read. He does not wait, because the rush is not waiting.",
      say: "A quarterback finishes his drop, and his back foot hits. What does he do? Tap the answer you think is right.",
      teaches: heading("Rules", "The drop and the feet"),
    }),
    questionSlide({
      id: "nfl12-check-down",
      heading: "All covered",
      figure: READS_TRIPS,
      stem: "Reads 1, 2 and 3 are all covered. Where does the ball go?",
      options: [
        "To read 1 anyway",
        "To the check-down, C",
        "Into the ground, to stop the clock",
      ],
      answer: 1,
      why: "When the three reads are covered, the check-down is the answer: a short pass, here to the back, so that the play does not end with nothing.",
      say: "Look at the picture. Reads one, two and three are all covered. Where does the ball go? Tap the answer you think is right.",
      teaches: heading("Rules", "The progression"),
    }),
    questionSlide({
      id: "nfl12-grounding",
      heading: "Rolling out",
      stem: "Under pressure, a quarterback rolls outside the tackle box and throws the ball out of bounds, past the line of scrimmage, with no receiver near. What is it?",
      options: [
        "Intentional grounding",
        "A legal throwaway",
        "An illegal forward pass",
      ],
      answer: 1,
      why: "Outside the tackle box, a throw that reaches the line of scrimmage is legal. Inside the box, the same throw with no eligible receiver nearby would be intentional grounding.",
      say: "Under pressure, a quarterback rolls outside the tackle box and throws the ball out of bounds, past the line of scrimmage, with no receiver near. What is it? Tap the answer you think is right.",
      teaches: heading("Rules", "Nothing open"),
    }),
    questionSlide({
      id: "nfl12-eyes",
      heading: "Where he looks",
      stem: "The quarterback stares at his receiver on the left, and the deep safety slides left. Where is the better throw?",
      options: [
        "To the left, where he is looking",
        "To the right, where the safety was",
        "Straight at the safety, to beat him",
      ],
      answer: 1,
      why: "The safety followed the quarterback's eyes, so the space he left is on the right. The eyes move defenders: look one way, throw the other.",
      say: "The quarterback stares at his receiver on the left, and the deep safety slides left. Where is the better throw? Tap the answer you think is right.",
      teaches: heading("Rules", "Anticipation and the eyes"),
    }),
    questionSlide({
      id: "nfl12-fifty-yards",
      heading: "A short pass",
      stem: "On 17 Dec the 49ers threw a short pass to Christian McCaffrey that went 50 yards for a touchdown. How is that possible?",
      options: [
        "Most of the yards came after the catch",
        "It was thrown 50 yards through the air",
        "It was a throwaway that the back caught",
      ],
      answer: 0,
      why: "ESPN calls it short, a throw of about 15 yards or less past the line, so most of the 50 yards came after the catch. A short ball to a runner in space can win the drive.",
      say: "On the seventeenth of December the Forty-Niners threw a short pass to Christian McCaffrey that went fifty yards for a touchdown. How is that possible? Tap the answer you think is right.",
      teaches: heading("Cases", "A short pass, fifty yards"),
    }),
  ],
};

export default deck;
