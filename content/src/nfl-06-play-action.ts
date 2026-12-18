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
import { pass } from "./nfl/pass-plays";

/**
 * Session 6 of the NFL course: play action and the bootleg. Principle: a run game the defense
 * must respect sets up the pass: play action makes linebackers step up and safeties look in, and
 * the same look must lead to different plays. Rules: the fake, what the defense does, the boot, a
 * naked boot and a boot with a pulling guard, and under center and the shotgun. Cases: a boot
 * off outside zone, how often the 49ers use motion and play action (one tracker; trackers
 * disagree), and one thing to watch for. The concepts are common football knowledge; the 2026
 * numbers are from a research note of 18 December 2026. This course has no fact ledger, as the
 * person chose.
 */

const SOURCE_TRACKER = `<span class="small">muffed.ai team page, through Week 15: one tracker</span>`;

const deck: DeckSource = {
  id: "nfl-06-play-action",
  version: 1,
  title: "Play action and the bootleg",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 6 of 16. A run game the defense must respect sets up the pass: the play fake, what it does to the defense, and the bootleg. The 49ers facts are as of 18 December 2026.",
      "Welcome to session six of sixteen, on play action and the bootleg. Session five showed how a run is blocked. This session shows how the same look is used to throw: the fake handoff, what it does to the defense, and the quarterback who rolls out away from it. We cover both kinds of boot, and what the Forty-Niners lean on this season. The Forty-Niners facts are as of the eighteenth of December, twenty twenty-six. First the principle, then the rules, then the cases. Five questions close the session.",
    ),

    principle(
      "Respect the run",
      `<p>A defense must respect a run it can see: if it ignores the run, it gets run on.</p>` +
        `<p>So when it sees a run look, linebackers step up and safeties look in.</p>` +
        `<p>Play action uses that, then throws.</p>`,
      "Here is the idea behind this session. A defense has to respect a run that it can see. If it ignores the run, the offense simply runs, and gains yards. So when the defenders see a run look, the linebackers step up toward the line, and the safeties look in, toward the ball. Play action takes advantage of that. It shows the run, the defenders react to it, and then the quarterback throws into the space they have just left.",
    ),
    principle(
      "The same look, different plays",
      `<p>The defense has to guess, so the offense shows one look and calls different plays from it.</p>` +
        `<p>Analysts find that play action's value barely tracks how well the run game is going: what matters is that the look is believable.</p>` +
        `<p>${hl("A run game the defense must respect sets up the pass: play action makes linebackers step up and safeties look in, and the same look must lead to different plays.")}</p>`,
      "So here is the principle. The offense shows one look and calls different plays from it, so the defense cannot just guess. Some of those plays are runs, and some are fakes that become passes. One thing may surprise you. Analysts who have studied play action find that its value barely tracks how well the run game is going. What matters is that the look is believable. A run game the defense must respect sets up the pass: play action makes linebackers step up and safeties look in, and the same look must lead to different plays.",
    ),

    rule(
      "The fake",
      figure(
        pass("run look") + pass("play action"),
        1,
        "The run, then the same path as a fake.",
      ) +
        `<p>The fake must <b>match the run</b>: the same steps, the back on the same path.</p>` +
        `<p>The dotted path is the fake. The quarterback keeps the ball.</p>`,
      "First, the fake. On a run, the back takes the handoff and runs the path in the top picture. On play action, the back runs exactly the same path, but the quarterback keeps the ball, and the path is a fake, shown dotted. The fake has to match the run: the same steps, the same path for the back, the same arm movement by the quarterback. If it looks different, the defense can tell, and it will not step up. A fake only works when it looks like the real thing.",
    ),
    rule(
      "What the defense does",
      figure(
        pass("defense steps up"),
        2,
        "The second level answers the run look.",
      ) +
        `<p><b>Linebackers</b> step up toward the line.</p>` +
        `<p><b>Safeties</b> look in, and step in.</p>` +
        `<p>The space they leave is the space the pass uses.</p>`,
      "Now look at the defense. These are the linebackers and the safeties, the second level, answering the run look. The linebackers step up toward the line of scrimmage, because that is where a run is stopped. The safeties look in, toward the ball, and step in with them. Each of those steps leaves space behind. The linebackers have left the middle of the field, and the safeties have given up some of the deep area. That is the space the pass is designed to use.",
    ),
    rule(
      "The boot",
      figure(
        pass("boot"),
        3,
        "A boot to the left, with routes at three depths.",
      ) +
        `<p>The <b>boot</b>: the quarterback rolls away from the fake.</p>` +
        `<p>Three routes, three depths: the <b>flat</b>, a <b>deep crossing route</b>, a <b>clear-out</b> deep.</p>`,
      "The most common throw off a fake is the boot, short for bootleg. The back fakes to the right, and the quarterback keeps the ball and rolls to the left, away from the fake, away from the defenders who were just sent toward it. His receivers run routes at three depths. A short route to the flat, near the sideline. A deep crossing route that runs behind the linebackers. And a clear-out, a deep route whose job is to pull defenders away from the others. He picks the one the defense leaves open.",
    ),
    rule(
      "Naked or guarded",
      figure(
        pass("naked boot") + pass("guard boot"),
        4,
        "A naked boot, then a guarded one.",
      ) +
        `<p><b>Naked</b>: no one blocks the end (ringed): beat him, or throw early.</p>` +
        `<p><b>Guarded</b>: a guard pulls and blocks him.</p>`,
      "A boot has one problem. The quarterback is rolling toward the side where the defensive end stands, and the line has been blocking the other way. In a naked boot, nobody blocks that end, shown with the ring. The quarterback has to beat him with his legs, or throw before he arrives. In the second picture, a guard pulls to the left and blocks the end, so the quarterback has time. The naked boot surprises the defense more, and the guarded boot gives the quarterback more protection.",
    ),
    rule(
      "Under center and shotgun",
      `<p>Under center helps the fake: the steps, the handoff and the back's path all look the same as a run.</p>` +
        `<p>Play action from the shotgun exists too, and the fake still has to look like the run.</p>`,
      "Where the quarterback stands matters a little. Under center, he is right behind the center and turns his back to the defense for the handoff, so the fake looks exactly the same as a run: the same steps, the same turn, the same path for the back. That is why under center helps the fake. But play action from the shotgun exists too. The quarterback is standing back, the back runs toward him, and the fake still has to look like the run. Either way, the look is what counts.",
    ),

    example(
      "The boot off wide zone",
      figure(pass("zone boot"), 5, "A drawn boot off outside zone.") +
        `<p>Suppose the line blocks outside zone, as on the run in session 5.</p>` +
        `<p>The back fakes right, the quarterback rolls left, and the backside end (ringed) is the one defender no one blocks.</p>` +
        `<p class="small">Our drawing, not a 49ers play.</p>`,
      "Here is a case we draw ourselves, so treat it as a supposition. The line blocks outside zone, exactly as it did in session five: everyone steps to the right, in doubles. The back fakes to the right. But the quarterback keeps the ball and rolls to the left, away from all that blocking. The only defender who is not blocked is the backside end, shown with the ring. That is the cost of the boot. The look is the same as the run, but the play goes to the one place the run was not going.",
    ),
    example(
      "Motion and play action",
      `<p>By one tracker, through Week 15, the 49ers use <b>play action on 22.5%</b> of plays: 18th of 32 teams.</p>` +
        `<p>They move someone before the snap on about <b>60%</b>, the most in the league.</p>` +
        `<p>So this season they lean on motion more than on play action. Trackers disagree.</p>` +
        `<p class="small">A reading, ours: motion and runs that look alike do part of what a fake does.</p>${SOURCE_TRACKER}`,
      "Now the Forty-Niners, with a number to read carefully. By one tracker, through week fifteen, they use play action on about twenty-two and a half percent of plays, which ranks eighteenth of thirty-two teams. That is the middle of the league. By the same tracker they move someone before the snap on about sixty percent of plays, the most in the league. So this season they lean on motion more than on play action. Trackers disagree, so take both as rough. A reading, which is ours: motion and runs that look alike do some of what a fake does.",
    ),
    example(
      "Watch for",
      env(
        "note",
        "In the next 49ers game, on a play action pass, do the linebackers step forward before they drop?",
        { label: "Watch for" },
      ),
      "One thing to look for in the next Forty-Niners game. When you see a fake handoff, watch the linebackers, not the quarterback. Do they step forward, toward the line, before they drop back into their pass coverage? If they do, the fake worked: they respected the run. If they do not, the fake did not fool them, and the throw will be harder. Either way, you are reading what the defense believed.",
    ),

    questionSlide({
      id: "nfl6-different-path",
      heading: "The wrong path",
      stem: "On a play fake, the back runs a different path from the one he runs on the real run. What does the defense learn?",
      options: [
        "Nothing: they cannot tell",
        "That it is a fake",
        "That it is a screen",
      ],
      answer: 1,
      why: "The fake has to match the run: the same steps, the same path. A different path tells the defense it is a fake, so the linebackers do not step up.",
      say: "On a play fake, the back runs a different path from the one he runs on the real run. What does the defense learn? Tap the answer you think is right.",
      teaches: heading("Rules", "The fake"),
    }),
    questionSlide({
      id: "nfl6-open-end",
      heading: "No one blocks him",
      figure: pass("pistol boot"),
      stem: "No one blocks the end on the side the quarterback rolls to. What must he do?",
      options: [
        "Hand the ball to the back",
        "Wait for a guard to block him",
        "Beat the end, or throw early",
      ],
      answer: 2,
      why: "This is a naked boot: no one blocks the backside end, so the quarterback must beat him with his legs or throw before he arrives. A guard would have to pull to block him.",
      say: "Look at the picture. No one blocks the end on the side the quarterback rolls to. What must he do? Tap the answer you think is right.",
      teaches: heading("Rules", "Naked or guarded"),
    }),
    questionSlide({
      id: "nfl6-step-up",
      heading: "Space behind them",
      stem: "On a fake, the linebackers step up toward the line before they drop. What does that give the pass?",
      options: [
        "More time on the play clock",
        "One fewer defender on the field",
        "Space behind them",
        "A blocked backside end",
      ],
      answer: 2,
      why: "A linebacker who steps up has left the middle of the field behind him. The pass is designed to use that space, with a route that crosses behind the linebackers.",
      say: "On a fake, the linebackers step up toward the line before they drop. What does that give the pass? Tap the answer you think is right.",
      teaches: heading("Rules", "What the defense does"),
    }),
    questionSlide({
      id: "nfl6-motion-or-fake",
      heading: "This season",
      stem: "By one tracker, through Week 15, how do the 49ers' motion and play action compare?",
      options: [
        "They use play action far more often than motion",
        "They use motion far more",
        "They use both on about the same share of plays",
      ],
      answer: 1,
      why: "By one tracker they move someone before the snap on about 60% of plays, the most in the league, and use play action on 22.5%, 18th of 32. So they lean on motion more. Trackers disagree on what counts.",
      say: "By one tracker, through week fifteen, how do the Forty-Niners' motion and play action compare? Tap the answer you think is right.",
      teaches: heading("Cases", "Motion and play action"),
    }),
    questionSlide({
      id: "nfl6-weak-run-game",
      heading: "A weak run game",
      stem: "A team's run game is struggling. What do analysts find about its play action?",
      options: [
        "Its value barely tracks the run game",
        "It cannot work at all when the run game is weak",
        "It works better than ever when the run game is weak",
      ],
      answer: 0,
      why: "Analysts find that the value of play action barely tracks how well the run game is going. What matters is that the run look is believable to the defense.",
      say: "A team's run game is struggling. What do analysts find about its play action? Tap the answer you think is right.",
      teaches: heading("Principle", "The same look, different plays"),
    }),
  ],
};

export default deck;
