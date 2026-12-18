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
import { gaps, run } from "./nfl/offense-plays";

/**
 * Session 5 of the NFL course: run blocking, zone and gap. Principle: a run is designed by how the
 * line blocks: zone blocks an area and lets the back choose the hole, gap blocks people at angles
 * and brings a pulling blocker to a chosen hole. Rules: the gaps, outside zone, the back's three
 * choices, inside and split zone, power, counter and trap, and the tell at the snap. Cases: the
 * base run of a Shanahan-style offense, a drawn cutback, and one thing to watch for. The concepts
 * are common football knowledge; the two 2026 facts are from a research note of 18 December 2026.
 * This course has no fact ledger, as the person chose.
 */

const SOURCE_KUBIAK = `<span class="small">ABC7, December 2026</span>`;

const deck: DeckSource = {
  id: "nfl-05-run-blocking",
  version: 1,
  title: "Run blocking, zone and gap",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 5 of 16. A run is designed by how the line blocks it: the gaps, outside, inside and split zone, power, counter and trap, and the tell at the snap. The 49ers facts are as of 18 December 2026.",
      "Welcome to session five of sixteen, on run blocking. Session four read what happens before the snap. This session reads what the line does after it, because a running play starts with the blockers. We cover the gaps, the zone runs, the gap runs, and the one thing to watch at the snap that tells them apart, with the Forty-Niners as our example. The Forty-Niners facts are as of the eighteenth of December, twenty twenty-six. First the principle, then the rules, then the cases. Five questions close the session.",
    ),

    principle(
      "A run begins with the line",
      `<p>A running play starts with the blockers, not the back.</p>` +
        `<p>Before anyone takes the handoff, the line has a plan for the defenders in front of it.</p>` +
        `<p>So to read a run, watch the line.</p>`,
      "Here is the idea behind this session. A running play starts with the blockers, not the back. Before anyone takes the handoff, the five linemen, and sometimes a tight end or a fullback, have a plan for the defenders in front of them, and that plan decides where the run can go. So to read a run, you watch the line. The back's job is to find the hole that the blocking makes. This session shows how that plan is built, in two big families.",
    ),
    principle(
      "Zone or gap",
      `<p><b>Zone</b>: each lineman blocks an area, and the back chooses the hole.</p>` +
        `<p><b>Gap</b>: each blocker takes a man, at an angle, and a pulling blocker leads to a chosen hole.</p>` +
        `<p>${hl("A run is designed by how the line blocks: zone blocks an area and lets the back choose the hole; gap blocks people at angles and brings a pulling blocker to a chosen hole.")}</p>`,
      "There are two big families. In zone blocking, each lineman blocks an area of the field, whoever shows up in it, and the back chooses the hole after he sees how the defense reacted. In gap blocking, the blockers take particular men, often at angles, and a pulling blocker leads through a hole that was chosen before the snap. So a run is designed by how the line blocks. Zone blocks an area and lets the back choose the hole. Gap blocks people at angles and brings a pulling blocker to a chosen hole.",
    ),

    rule(
      "The gaps",
      figure(gaps(), 1, "The gaps along the line, A to D.") +
        `<p>A <b>gap</b> is the lane between two blockers.</p>` +
        `<p><b>A</b>: center and guard. <b>B</b>: guard and tackle. <b>C</b>: tackle and tight end. <b>D</b>: outside the tight end.</p>`,
      "First, the language. A gap is the lane between two blockers. The A gap is between the center and a guard, one on each side. The B gap is between a guard and a tackle. The C gap is between a tackle and the tight end. And the D gap is outside the tight end. In the picture the lanes are shaded above the line, D to A on the left, then A to D on the right. Coaches and announcers use these letters all the time, so learn them once, and you will hear them in every broadcast.",
    ),
    rule(
      "Outside zone",
      figure(
        run("outside zone"),
        2,
        "Outside zone to the right: three double teams, one climb.",
      ) +
        `<p>Every lineman <b>steps the same way</b> and blocks whoever shows in his area.</p>` +
        `<p>Two linemen <b>double</b> a defender, then one <b>climbs</b> to a linebacker.</p>`,
      "Now outside zone, also called wide zone. At the snap every lineman steps the same way, here to the right, and blocks whoever shows up in his area. Nobody has a named man. In the picture the linemen work in pairs: two of them double team a defender, and then one of the two lets go and climbs to the next level, to block a linebacker, shown with the dotted line. The line moves like one wall, sliding sideways, and the defenders have to run to keep up with it.",
    ),
    rule(
      "Bang, bend, bounce",
      figure(
        run("bang bend bounce"),
        3,
        "The back's three choices at the ringed defender.",
      ) +
        `<p>The back aims at the outside leg of the tight end and reads the first defender outside.</p>` +
        `<p><b>Bang</b>: he stays wide, cut up inside. <b>Bounce</b>: he squeezes in, go around. <b>Bend</b>: the flow is clogged, cut back across.</p>`,
      "Zone runs are read by the back. He aims at the outside leg of the tight end, then watches the first defender outside, the one with the ring around him. If that defender stays wide, the back cuts up inside him: that is called a bang. If the defender squeezes inside, the back goes around him, to the outside: a bounce. And if everything toward the sideline is clogged, the back plants his foot and cuts back across the field, behind the flow. That is a bend. Bang, bend, bounce: three choices, one read.",
    ),
    rule(
      "Inside and split zone",
      figure(
        run("split zone"),
        4,
        "Split zone: the fullback crosses to the ringed end.",
      ) +
        `<p><b>Inside zone</b>: the back aims at the guard, and cutbacks are more common.</p>` +
        `<p><b>Split zone</b>: a fullback or tight end crosses the formation at the snap to block the backside end.</p>`,
      "Two more zone runs. Inside zone is the same idea with the back aiming at the guard, close to the center, so the run goes up the middle, and cutbacks are more common. Split zone adds a trick. The line still blocks zone, but at the snap a fullback or a tight end crosses the formation, behind the line, to block the defensive end on the far side, the backside end, shown with the ring. He cuts off the one defender who could chase the play from behind.",
    ),
    rule(
      "Power, counter, trap",
      figure(run("power"), 5, "Power: the backside guard pulls.") +
        `<p><b>Power</b>: the backside guard pulls and leads through the hole.</p>` +
        `<p><b>Counter</b>: two pull: a guard kicks out the end, and a tackle, tight end or fullback leads.</p>` +
        `<p><b>Trap</b>: a defender is let through, and blocked from the side.</p>`,
      "Now the gap runs. In power, the guard on the far side pulls: he leaves his spot, runs behind the line, and leads the back through the hole, as in the picture. In counter, two blockers pull. A guard kicks out the end, and a tackle, a tight end or a fullback leads through behind him, and the back takes a counter step, one step the wrong way first, before he runs the other. In a trap, a defender is let through on purpose, and a pulling guard blocks him from the side.",
    ),
    rule(
      "The tell, at the snap",
      `<p>A <b>puller means gap</b>: a lineman who turns and runs behind the line.</p>` +
        `<p>Counter has a second mark: the back's counter step, one step one way before he runs the other.</p>` +
        `<p>No puller does not mean zone: duo, iso and dive are gap blocks too.</p>`,
      "Here is the tell, the thing to watch at the snap. A puller means gap. If a guard or a tackle turns and runs behind the line, it is a gap run, and you know which kind of run you are watching. A counter has a second mark, the back's counter step. But be careful with the reverse. No puller does not mean zone. Plays called duo, iso and dive are gap blocks too: each blocker has a man, and nobody pulls. So a puller is a sure sign, and its absence is not.",
    ),

    example(
      "The base run",
      `<p>In Shanahan-style offenses, outside zone is the base run.</p>` +
        `<p>Klay Kubiak, the 49ers' offensive coordinator, calls the run game <b>"the foundation"</b>.</p>` +
        `<p>Kyle Juszczyk is their fullback, a back whose job is to block.</p>${SOURCE_KUBIAK}`,
      "Now the Forty-Niners. In the Shanahan style of offense, outside zone is the base run, the one the rest of the running game grows from. We have no number for how often they run it, so we will not give one. What we do have is a word. Klay Koo-bee-ack, the offensive coordinator, calls the run game the foundation, in an ABC7 story from December. And Kyle Yoos-check is the Forty-Niners' fullback, a back whose job is to block, who can lead through a hole or cross the formation.",
    ),
    example(
      "A cutback",
      figure(run("cutback"), 6, "A drawn cutback.") +
        `<p>Suppose the linebackers run hard to the outside.</p>` +
        `<p>The back plants and cuts back across the field, through the gap they left.</p>` +
        `<p class="small">Our drawing, not a 49ers play.</p>`,
      "Here is a case we draw ourselves, so treat it as a supposition. On outside zone the whole defense is chasing the play toward the sideline. Suppose the linebackers run hard to the outside, as the arrows show. The back, who has been reading them, plants his foot and cuts back across the field, through the gap they left. That is the bend. It works because the blocking has dragged the defense one way, and a defender running full speed outside cannot turn back in time.",
    ),
    example(
      "Watch for",
      env(
        "note",
        "In the next 49ers game, watch the linemen's first step at the snap. Do they all step one way, or does a guard pull?",
        { label: "Watch for" },
      ),
      "One thing to look for in the next Forty-Niners game. At the snap, watch the linemen's first step. Does a guard turn and run behind the line? A puller means gap. If nobody pulls, you cannot be sure, because duo, iso and dive are gap runs with no puller. You will not catch it every time, because the snap is fast, but once you watch the line instead of the ball, the kind of run starts to tell itself.",
    ),

    questionSlide({
      id: "nfl5-the-puller",
      heading: "The pulling guard",
      figure: run("trap"),
      stem: "At the snap the left guard turns and runs behind the line. What does that suggest?",
      options: ["A zone run", "A gap run", "A pass play"],
      answer: 1,
      why: "A puller means gap: a lineman who runs behind the line is trapping or leading, which is gap blocking. In zone blocking the linemen step together and block areas.",
      say: "Look at the picture. At the snap the left guard turns and runs behind the line. What does that suggest? Tap the answer you think is right.",
      teaches: heading("Rules", "The tell, at the snap"),
    }),
    questionSlide({
      id: "nfl5-squeeze",
      heading: "Read the end",
      stem: "On outside zone, the first defender outside the tight end squeezes down inside. What does the back choose?",
      options: [
        "Bounce, around him",
        "Bang, up inside him",
        "Bend, back across",
      ],
      answer: 0,
      why: "When the first defender outside squeezes in, the edge is open, so the back goes around him: a bounce. A bang is for a defender who stays wide, and a bend is for a front side that is clogged.",
      say: "On outside zone, the first defender outside the tight end squeezes down inside. What does the back choose? Tap the answer you think is right.",
      teaches: heading("Rules", "Bang, bend, bounce"),
    }),
    questionSlide({
      id: "nfl5-which-gap",
      heading: "Which gap?",
      figure: gaps(0),
      stem: "Which gap is marked with the question mark?",
      options: ["A", "B", "C", "D"],
      answer: 3,
      why: "The marked lane is outside the tight end: the D gap. A is between center and guard, B between guard and tackle, and C between tackle and tight end.",
      say: "Look at the picture. Which gap is marked with the question mark? Tap the answer you think is right.",
      teaches: heading("Rules", "The gaps"),
    }),
    questionSlide({
      id: "nfl5-which-run",
      heading: "Which run?",
      stem: "The linemen step together, and at the snap the fullback crosses behind the line to block the defensive end on the far side. Which run is it?",
      options: ["Inside zone", "Power", "Trap", "Split zone"],
      answer: 3,
      why: "A fullback or tight end who crosses the formation at the snap to block the backside end is the mark of split zone. Inside zone has no crossing blocker, and power and trap have a pulling lineman.",
      say: "The linemen step together, and at the snap the fullback crosses behind the line to block the defensive end on the far side. Which run is it? Tap the answer you think is right.",
      teaches: heading("Rules", "Inside and split zone"),
    }),
    questionSlide({
      id: "nfl5-base-run",
      heading: "The base run",
      stem: "In general words, which run is the base of a Shanahan-style offense?",
      options: ["Trap", "Wide zone", "Counter", "Power"],
      answer: 1,
      why: "Shanahan-style offenses build their running game on outside zone, also called wide zone. Klay Kubiak, the 49ers' offensive coordinator, calls the run game the foundation.",
      say: "In general words, which run is the base of a Shanahan-style offense? Tap the answer you think is right.",
      teaches: heading("Cases", "The base run"),
    }),
  ],
};

export default deck;
