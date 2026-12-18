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
import { protect } from "./nfl/protection";

/**
 * Session 8 of the NFL course: pass protection. Principle: the line must block every rusher the
 * quarterback cannot throw away from, and if more rush than are blocked, the ball must come out
 * at once, to the spot the extra rusher left. Rules: the count, the Mike call, slide and man
 * protection, five, six or seven blockers, hot routes and sight adjustments, and the chip. Cases:
 * the left tackle against an edge rusher (drawn, in general words; Trent Williams is the 49ers'
 * left tackle), a sack counted rusher by rusher, and one thing to watch for. The concepts are
 * common football knowledge; the one 2026 fact is from a research note of 18 December 2026. This
 * course has no fact ledger, as the person chose.
 */

const deck: DeckSource = {
  id: "nfl-08-protection",
  version: 1,
  title: "Pass protection",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 8 of 16. The line must block every rusher the quarterback can't throw away from: the count, the Mike call, slide and man protection, hot routes and the chip. The 49ers facts are as of 18 December 2026.",
      "Welcome to session eight of sixteen, on pass protection. Session seven showed where the ball goes. This session shows what keeps the quarterback alive long enough to throw it. We cover how the line counts rushers against blockers, how it names the man each blocker has, what happens when a rusher is left free, and the chip. The Forty-Niners facts are as of the eighteenth of December, twenty twenty-six. First the principle, then the rules, then the cases. Five questions close the session.",
    ),

    principle(
      "Block every rusher",
      `<p>A quarterback can throw away from a defender he can see, but not from one who has reached him.</p>` +
        `<p>So every rusher needs a blocker, or the ball must be gone before he arrives.</p>`,
      "Here is the idea behind this session. A quarterback cannot throw while a defender is hitting him. So every rusher, every defender who might reach him, needs a blocker, or the ball has to be gone before that rusher arrives. That is the whole job of protection, and it is a job of counting. How many are coming, and how many are blocking? The rest of the session is about how the offense makes that count come out even, and what it does when it cannot.",
    ),
    principle(
      "The count",
      `<p>Count the rushers, then the blockers.</p>` +
        `<p>${hl("The line must block every rusher the quarterback can't throw away from. If more rush than are blocked, the ball must come out at once, to the spot the extra rusher left.")}</p>`,
      "So here is the principle. Count the rushers, then count the blockers. If the blockers are at least as many as the rushers, every rusher can be matched, and the quarterback has time. If more rush than are blocked, one of them is free, and the quarterback has no time at all. The ball must come out at once, and it should go to the spot the extra rusher left, because that spot is the one place the defense has just given up. The line must block every rusher the quarterback cannot throw away from.",
    ),

    rule(
      "The count",
      figure(protect("count"), 1, "Five rush, five block.") +
        `<p>Four linemen rush, and so does the middle linebacker (ringed).</p>` +
        `<p>Five blockers: every rusher has a man.</p>`,
      "Here is a count. Four defensive linemen rush, and the middle linebacker rushes too, the ringed defender: five rushers. The offense has five blockers, the five linemen. Each one has a bar to a defender in the picture, so every rusher has a man. Notice the center. He has no lineman in front of him, so he takes the linebacker who is coming through the middle. When the count comes out even, the line can hold, and the quarterback can wait for the receivers to get open.",
    ),
    rule(
      "The Mike call",
      figure(protect("mike"), 2, "The middle linebacker, named Mike.") +
        `<p>The center, or the quarterback, names the middle linebacker: <b>Mike</b>.</p>` +
        `<p>Then each blocker knows his man, and the count starts from him.</p>`,
      "How does the line know who is whose? It starts with a call. The center, or the quarterback, names the middle linebacker. The name is Mike. Once everyone knows where Mike is, each blocker can work out his own man from that one reference. The line has a few seconds before the snap, and the defense may move, so the call is how five linemen agree on the same count. In the picture, the ringed defender is Mike. Later sessions will refer to this call.",
    ),
    rule(
      "Slide and man",
      `<p><b>Slide</b> protection: the line moves one way and blocks <b>areas</b>; the back takes the other side.</p>` +
        `<p><b>Man</b> protection: each blocker takes <b>one rusher</b>.</p>` +
        `<p>Either way, the Mike call sets the count.</p>`,
      "There are two ways to match blockers and rushers. In slide protection, the line moves together in one direction, and each lineman blocks an area, whoever comes through it. The back, or another blocker, takes the rusher on the other side. In man protection, each blocker is given one rusher and stays with him, wherever he goes. Slide is simpler against many different fronts. Man gives each blocker one job. Either way, the Mike call is what lets the line set the count before the snap.",
    ),
    rule(
      "Five, six or seven",
      figure(protect("max protect"), 3, "Seven blockers: max protect.") +
        `<p><b>Five</b> block: the line.</p>` +
        `<p><b>Six</b>: a back or tight end stays in. <b>Seven or more</b> is <b>max protect</b>.</p>`,
      "How many players block? Five is the offensive line alone. Six means a back or a tight end stays in to block, instead of running a route. Seven or more is called max protect, as in the picture: the line, the tight end and the back all block. Every blocker who stays in is a receiver who does not go out. So max protect buys time, and costs receivers. An offense chooses how many to keep in by how many rushers it expects, and how long it needs the quarterback to hold the ball.",
    ),
    rule(
      "Hot routes",
      figure(protect("hot route"), 4, "Six rush, five block: a hot route.") +
        `<p>If a rusher comes unblocked (ringed), the receiver in his area <b>breaks early</b>: a hot route, or a sight adjustment.</p>` +
        `<p>The ball comes out at once, to the spot he left.</p>`,
      "Sometimes the count comes out wrong, because the defense sends a blitz: here, an outside linebacker rushing along with the line. Six rush, five block, and the ringed rusher is free. The offense has a plan. The receiver in that area breaks his route early, a quick one, and the quarterback throws to him at once, before the free rusher arrives. That is a hot route, and a receiver's choice to adjust on his own, because he sees the blitz too, is called a sight adjustment.",
    ),
    rule(
      "The chip",
      figure(protect("chip"), 5, "A chip, then a route.") +
        `<p>A <b>chip</b>: a back or tight end hits the edge rusher, then runs his route.</p>` +
        `<p>It helps the tackle, without staying in.</p>`,
      "One more tool, between blocking and running a route. In a chip, a back or a tight end, who is mostly a receiver on this play, hits the edge rusher on the way out, one quick block with a bar in the picture, and then runs his route, the dotted line. The tackle gets a little help, and the receiver gets out, only a step later. A chip does not make the count come out even. It makes the one-on-one at the edge a little easier.",
    ),

    example(
      "The left tackle",
      figure(
        protect("tackle alone"),
        6,
        "A left tackle alone against the edge rusher.",
      ) +
        `<p>Trent Williams is the 49ers' left tackle.</p>` +
        `<p>Suppose a left tackle alone against the edge rusher (ringed): no chip, no tight end, no help.</p>` +
        `<p class="small">Our drawing, not a claim about any game.</p>`,
      "Now the Forty-Niners. Trent Williams is their left tackle. We have no count of how often he is alone, so we will not claim one. What we can draw is the situation that every left tackle knows. A left tackle alone against an edge rusher: the rusher is ringed, and there is no chip, no tight end, and no back to help. It is one of the hardest blocks on the line, a one-on-one in space, and it is why a chip or a tight end can be worth a lot to a tackle.",
    ),
    example(
      "A sack, counted",
      figure(protect("free rusher"), 7, "Six rush, five block.") +
        `<p>Suppose a sack. Count: <b>six rushers</b>, <b>five blockers</b>: one rusher was free.</p>` +
        `<p>Was it the protection, a missed hot throw, or coverage that held?</p>` +
        `<p class="small">Our drawing, not a 49ers play.</p>`,
      "Here is a case we draw ourselves, so treat it as a supposition. Suppose a sack. Count it rusher by rusher. Six rushers, and five blockers, so one rusher, the ringed one, was free. That tells you where to look, but not yet why. Was it the protection, because the line was never going to match six? Was it a missed hot throw, because a receiver broke early and the ball did not come? Or did the coverage hold, so that the quarterback had nobody open? Counting is where the question starts.",
    ),
    example(
      "Watch for",
      env(
        "note",
        "In the next 49ers game, before a passing down, count the defenders who might rush, then the blockers.",
        { label: "Watch for" },
      ),
      "One thing to look for in the next Forty-Niners game. Before a passing down, count the defenders who might rush: the linemen, and any linebacker or defensive back standing near the line. Then count the offense's blockers. If the two numbers are even, the quarterback has time. If the defense has one more, watch for the quick throw. You will not be exact, because the defense often waits until the last second, but the count is the best clue you have before the snap.",
    ),

    questionSlide({
      id: "nfl8-six-blockers",
      heading: "Count them",
      stem: "The defense sends six rushers. The offense keeps in its five linemen and one back to block. How many rushers are free?",
      options: ["None", "One", "Two"],
      answer: 0,
      why: "Six blockers match six rushers, so every rusher has a man and none is free. If the back had gone out for a pass, one rusher would be free.",
      say: "The defense sends six rushers. The offense keeps in its five linemen and one back to block. How many rushers are free? Tap the answer you think is right.",
      teaches: heading("Principle", "The count"),
    }),
    questionSlide({
      id: "nfl8-who-is-mike",
      heading: "The Mike call",
      stem: "The center points at a defender and calls Mike. Whom does he mean?",
      options: [
        "The free safety on the far side",
        "A defensive end on the strong side",
        "The middle linebacker",
        "The nickel back in the slot",
      ],
      answer: 2,
      why: "The Mike call names the middle linebacker. Once everyone knows where he is, each blocker can work out his own man from that one reference.",
      say: "The center points at a defender and calls Mike. Whom does he mean? Tap the answer you think is right.",
      teaches: heading("Rules", "The Mike call"),
    }),
    questionSlide({
      id: "nfl8-free-rusher",
      heading: "A free rusher",
      figure: protect("pistol blitz", { around: true }),
      stem: "Six rush, five block, and the ringed rusher is free. What must the quarterback do?",
      options: [
        "Hold the ball until a receiver is open deep",
        "Throw at once, to where he left",
        "Step up and run toward the ringed rusher",
      ],
      answer: 1,
      why: "With a free rusher the ball must come out at once, to the spot he left: a hot route. The quarterback has no time to wait, and running toward the rusher makes it worse.",
      say: "Look at the picture. Six rush, five block, and the ringed rusher is free. What must the quarterback do? Tap the answer you think is right.",
      teaches: heading("Rules", "Hot routes"),
    }),
    questionSlide({
      id: "nfl8-hit-and-go",
      heading: "Hit, then run",
      stem: "A tight end hits the edge rusher, then runs his route. What is that called?",
      options: ["Slide protection", "A hot route", "A chip"],
      answer: 2,
      why: "A chip is a quick hit on the edge rusher by a back or tight end, followed by his route. Slide protection moves the whole line, and a hot route is a receiver's early break.",
      say: "A tight end hits the edge rusher, then runs his route. What is that called? Tap the answer you think is right.",
      teaches: heading("Rules", "The chip"),
    }),
    questionSlide({
      id: "nfl8-what-the-count-says",
      heading: "After the sack",
      stem: "Six rush and five block, and the quarterback is sacked. What does the count tell you first?",
      options: [
        "The coverage held",
        "One rusher was not blocked",
        "The quarterback held the ball",
      ],
      answer: 1,
      why: "Six rushers against five blockers means one rusher was free, which is where to start. It does not yet say why: the protection, a missed hot throw or the coverage can each be the reason.",
      say: "Six rush and five block, and the quarterback is sacked. What does the count tell you first? Tap the answer you think is right.",
      teaches: heading("Cases", "A sack, counted"),
    }),
  ],
};

export default deck;
