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
import { readOption, rpo } from "./nfl/qb-reads";

/**
 * Session 13 of the NFL course: the option and the RPO. Principle: if you can't block a
 * defender, make him wrong: whatever he does, the ball goes the other way. Rules: the read option
 * (the end left unblocked, the mesh, give or keep), the run-pass option (one defender with two
 * jobs), the one-yard rule for linemen downfield, and why offenses built on play action from
 * under center tend to run fewer RPOs. Cases: Baltimore, as history with no number (the 49ers'
 * option and RPO rates are not on record), a drawn read option against an end who crashes or
 * stays wide, a drawn RPO against a nickel, and one thing to watch for. The concepts are common
 * football knowledge. This course has no fact ledger, as the person chose.
 */

const deck: DeckSource = {
  id: "nfl-13-option-and-rpo",
  version: 1,
  title: "Option and RPO",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 13 of 16. If you can't block a defender, make him wrong: the read option, the run-pass option, the one-yard rule, and why some offenses run fewer RPOs. The 49ers facts are as of 18 December 2026.",
      "Welcome to session thirteen of sixteen, on the option and the R P O. Session twelve showed the quarterback reading receivers. This session shows him reading a defender, and letting that defender decide the play. We cover the read option, the run-pass option, the one-yard rule that shapes it, and why some offenses run fewer of them. The Forty-Niners facts are as of the eighteenth of December, twenty twenty-six. First the principle, then the rules, then the cases. Five questions close the session.",
    ),

    principle(
      "Read him",
      `<p>An offense cannot block every defender.</p>` +
        `<p>So for one of them it does not try. It <b>reads</b> him.</p>` +
        `<p>The quarterback watches that one defender after the snap.</p>`,
      "An offense cannot block every defender. There are always one or two it cannot reach. So for one of them, it does not even try. It reads him. After the snap, the quarterback watches that one defender, and the defender's own movement makes the choice. This is the idea behind the option, and behind the run-pass option, the R P O.",
    ),
    principle(
      "Make him wrong",
      `<p>If the defender goes one way, the ball goes the other.</p>` +
        `<p>He cannot be right: whatever he does, he is wrong.</p>` +
        `<p>${hl("If you can't block a defender, make him wrong: whatever he does, the ball goes the other way.")}</p>`,
      "If the defender goes one way, the ball goes the other. He cannot be right, because whatever he does, the offense has the answer. That is the whole principle. If you cannot block a defender, make him wrong: whatever he does, the ball goes the other way. The rest of the session is two ways to do it: one with the quarterback running, and one with the quarterback throwing.",
    ),

    rule(
      "The read option",
      figure(readOption("read"), 1, "The mesh, then a give or a keep.") +
        `<p>The line leaves one <b>end</b> alone. At the <b>mesh</b> the quarterback holds the ball at the back's belly and reads him.</p>` +
        `<p>He <b>crashes</b> inside: the quarterback keeps. He stays <b>wide</b>: he gives.</p>` +
        `<p>Reading the end frees a blocker for someone else, and a running quarterback is an extra runner to account for.</p>`,
      "First, the read option. The line blocks, but it leaves one defensive end alone, the ringed one in the picture. The quarterback and the back meet at the mesh, the dot, and the quarterback holds the ball at the back's belly while he reads that end. If the end crashes inside, toward the back, the quarterback pulls the ball and keeps it, and runs around him. If the end stays wide, the quarterback gives the ball to the back, who runs behind the blocks. Reading the end instead of blocking him frees a blocker for someone else, and a quarterback who can run is an extra runner the defense must account for.",
    ),
    rule(
      "The RPO",
      figure(
        rpo("linebacker"),
        2,
        "Run blocks, and a throw behind the ringed linebacker.",
      ) +
        `<p>The line blocks a run. The quarterback reads <b>one defender with two jobs</b>, often a linebacker or the nickel back.</p>` +
        `<p>He <b>comes down</b> for the run: throw behind him. He <b>stays</b>: hand off.</p>`,
      "Now the run-pass option, the R P O. The line blocks for a run, as in the picture, and the back runs. But the quarterback is reading one defender who has two jobs, often a linebacker or the nickel back, the ringed one. If that defender comes down toward the line to stop the run, the quarterback does not hand off. He throws, to the receiver running behind him. If the defender stays where he is, the quarterback hands off, because the run has the numbers. Some of these decisions are made before the snap, by the numbers and the leverage.",
    ),
    rule(
      "The one-yard rule",
      `<p>A lineman may be no more than <b>one yard</b> past the line when the quarterback throws a pass that crosses it. A throw behind the line is exempt.</p>` +
        `<p>So an RPO throw comes out <b>fast</b>, or goes behind the line.</p>` +
        `<p class="small">College allows more.</p>`,
      "The rule that shapes the R P O is a rule about linemen. A lineman may be no more than one yard past the line of scrimmage when the quarterback throws a pass that crosses it. A throw behind the line is exempt. The line is run blocking on an R P O, so its linemen are moving forward. That is why the throw has to come out fast, before they are too far downfield, or go behind the line. College allows more than one yard.",
    ),
    rule(
      "Under center",
      `<p>Offenses built on play action from under center tend to run <b>fewer RPOs</b>.</p>` +
        `<p>At the fake the quarterback's back is turned to the defense.</p>` +
        `<p>RPO throws are quick, because of the one-yard rule. Play action sells deeper ones.</p>` +
        `<p class="small">A tendency, not a law.</p>`,
      "A tendency, and only a tendency. Offenses built on play action from under center tend to run fewer R P Os. One reason is the fake. From under center, the quarterback's back is turned to the defense at the fake, so he cannot read a defender. Another is the throw. R P O throws are quick, because of the one-yard rule, while play action is built to sell deeper ones. Neither is a law, and plenty of offenses mix the two.",
    ),

    example(
      "Baltimore, and the 49ers",
      `<p>In 2019 Baltimore built much of its offense on Lamar Jackson's running.</p>` +
        `<p>A quarterback who runs makes every read option real: the end cannot ignore him.</p>` +
        `<p>How often the 49ers run the option or the RPO is not on record here.</p>`,
      "A case from history, with no numbers. In twenty nineteen, Baltimore built much of its offense on Lamar Jackson's running. A quarterback who runs makes every read option real, because the end cannot ignore him. As for the Forty-Niners, how often they run the option or the R P O is not on record here, so we will not guess. What we can do is draw the idea.",
    ),
    example(
      "Suppose: a read option",
      figure(readOption("crash"), 3, "The end crashes: keep.") +
        figure(readOption("wide"), 4, "The end stays wide: give.") +
        `<p class="small">Our drawings, not a 49ers play.</p>`,
      "Two cases that we draw ourselves, so treat them as suppositions. In the top picture, the end crashes inside, toward the back. The quarterback keeps the ball and runs around him, and the back's run is only a fake, the dotted line. In the bottom picture, the end stays wide. Now the quarterback gives the ball to the back, who runs behind the blocks, and the quarterback's keep is the fake. The end made one choice, and either way he was wrong.",
    ),
    example(
      "Suppose: an RPO",
      figure(rpo("nickel"), 5, "The ringed nickel back must choose.") +
        `<p>Suppose the nickel back must choose between the run and the quick route behind him.</p>` +
        `<p>He comes down for the run: <b>throw that route</b>. He stays over the slot: <b>hand off</b>.</p>` +
        `<p class="small">Our drawing, not a 49ers play.</p>`,
      "A last case that we draw ourselves. The offense runs a play to the right, and the nickel back, the ringed defender over the slot, has two jobs. He must stop the run, and he must cover the slot receiver, who is running a quick route up and in behind him. If he comes down for the run, the quarterback throws that route, into the space he left. If he stays over the slot, the quarterback hands off, and the run has the numbers. Either way, the nickel back is wrong.",
    ),
    example(
      "Watch for",
      env(
        "note",
        "If a quarterback in the next 49ers game puts the ball in the back's belly, look at his eyes: are they on an unblocked end?",
        { label: "Watch for" },
      ),
      "One thing to look for in the next Forty-Niners game. If the quarterback puts the ball in the back's belly at the mesh and does not hand it off at once, watch his eyes. Are they on the defensive end, the one defender the line left alone? If they are, you are watching a read. Watch what the end does, and then what the quarterback does with the ball. He decides after the end has.",
    ),

    questionSlide({
      id: "nfl13-end-crashes",
      heading: "The end moves",
      stem: "In a read option, the end the quarterback reads crashes inside, toward the back. What does the quarterback do?",
      options: [
        "Gives the ball to the back, as he planned",
        "Keeps the ball and runs around the end",
        "Throws a quick route behind the end",
      ],
      answer: 1,
      why: "A crashing end has taken the back away, so the quarterback keeps the ball and runs around him. If the end stayed wide, he would give.",
      say: "In a read option, the end the quarterback reads crashes inside, toward the back. What does the quarterback do? Tap the answer you think is right.",
      teaches: heading("Rules", "The read option"),
    }),
    questionSlide({
      id: "nfl13-defender-stays",
      heading: "He stays",
      stem: "In an RPO, the one defender the quarterback reads stays where he is and does not come down for the run. What does the quarterback do?",
      options: [
        "Hands off to the back",
        "Throws the route behind the defender",
        "Keeps the ball and runs",
      ],
      answer: 0,
      why: "If the read defender stays, the run has the numbers, so the quarterback hands off. If he comes down for the run, the quarterback throws behind him.",
      say: "In an R P O, the one defender the quarterback reads stays where he is and does not come down for the run. What does the quarterback do? Tap the answer you think is right.",
      teaches: heading("Rules", "The RPO"),
    }),
    questionSlide({
      id: "nfl13-unblocked",
      heading: "On purpose",
      stem: "A read option leaves one defender unblocked on purpose. Which one?",
      options: [
        "The deep safety",
        "The end the quarterback reads",
        "The nose tackle in the middle",
      ],
      answer: 1,
      why: "The line leaves the end alone because the quarterback is reading him: what the end does decides whether the ball is given or kept.",
      say: "A read option leaves one defender unblocked on purpose. Which one? Tap the answer you think is right.",
      teaches: heading("Rules", "The read option"),
    }),
    questionSlide({
      id: "nfl13-lineman-downfield",
      heading: "A guard downfield",
      stem: "On an RPO, a guard is three yards past the line when the quarterback throws a pass that crosses it. Is that legal?",
      options: [
        "Yes: a guard is allowed three yards downfield",
        "No: one yard past the line is the most",
        "Yes: the throw was quick, so it is exempt",
      ],
      answer: 1,
      why: "A lineman may be no more than one yard past the line when the quarterback throws a pass that crosses it. A throw behind the line is exempt, but this one crossed it.",
      say: "On an R P O, a guard is three yards past the line when the quarterback throws a pass that crosses it. Is that legal? Tap the answer you think is right.",
      teaches: heading("Rules", "The one-yard rule"),
    }),
    questionSlide({
      id: "nfl13-fewer-rpos",
      heading: "Fewer RPOs",
      stem: "Why do offenses built on play action from under center tend to run fewer RPOs?",
      options: [
        "RPOs are against the rules from under center",
        "His back is turned at the fake, and play action sells deeper throws",
        "RPOs only work when the quarterback is a runner",
      ],
      answer: 1,
      why: "From under center the quarterback's back is turned at the fake, and an RPO's throws are quick because of the one-yard rule, while play action sells deeper ones. It is a tendency, not a law.",
      say: "Why do offenses built on play action from under center tend to run fewer R P Os? Tap the answer you think is right.",
      teaches: heading("Rules", "Under center"),
    }),
  ],
};

export default deck;
