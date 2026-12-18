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
import { lookFormation } from "./nfl/diagrams";
import {
  ALIGNMENTS,
  coverageDiagram,
  coverageShell,
  defenseDiagram,
  type PathSpec,
} from "./nfl/defense-plays";

/**
 * Session 10 of the NFL course: coverage. Principle: every coverage protects some throws and gives
 * up others, and the safeties before the snap, and how they move at it, tell you which. Rules: man
 * and zone, Cover 0 to 4 and 6, one deep safety or two, disguise, and pattern-match zone. Cases:
 * Seattle's 56-yard touchdown on third and 14 on 29 November (the coverage is not in the research,
 * so it is not named), two drawn coverages against the same routes, and one thing to watch for. The
 * concepts are common football knowledge; the 2026 facts are from a research note of 18 December
 * 2026. This course has no fact ledger, as the person chose.
 */

const UNDER = lookFormation({ backfield: "under", set: "2x2" });

/** At the snap, the safety on the left slides to the middle and the one on the right drops down. */
const SLIDE: PathSpec = {
  kind: "move",
  who: "S",
  near: 120,
  via: [[182, -80]],
  note: "the safety on the left slides to the middle of the field",
};
const DROP: PathSpec = {
  kind: "move",
  who: "S",
  near: 240,
  via: [[240, -48]],
  note: "the safety on the right drops down toward the line",
};

/** The same two routes against each coverage: a seam up the middle, and a short route to the flat. */
const ROUTES: PathSpec[] = [
  {
    kind: "route",
    who: "TE",
    via: [
      [254, -20],
      [190, -84],
    ],
    note: "the tight end runs a seam: up the right side, then in toward the middle of the field",
  },
  {
    kind: "route",
    who: "Z",
    via: [[350, -12]],
    note: "the receiver on the right runs a short out to the flat",
  },
];

const deck: DeckSource = {
  id: "nfl-10-coverage",
  version: 1,
  title: "Coverage",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 10 of 16. Every coverage protects some throws and gives up others: man and zone, Cover 0 to Cover 6, and how the safeties tell you which. The drawn coverages are examples, not real plays. The 49ers facts are as of 18 December 2026.",
      "Welcome to session ten of sixteen, on coverage. Session nine looked at who rushes. This session looks at who covers, and how. We cover man and zone, Cover zero, one, two, three, four and six, one deep safety or two, and how a defense disguises what it is doing. The drawn coverages are examples, not real plays. The Forty-Niners facts are as of the eighteenth of December, twenty twenty-six. First the principle, then the rules, then the cases. Five questions close the session.",
    ),

    principle(
      "Protect and give up",
      `<p>A defense cannot cover every throw at once.</p>` +
        `<p>A <b>coverage</b> is the plan for who covers whom, or what. Each plan <b>protects</b> some throws, deep or short, and <b>gives up</b> others.</p>` +
        `<p>The offense looks for the throw the plan gives up.</p>`,
      "A defense cannot cover every throw at once. It has eleven players, and the field is wide and deep. So a coverage is a plan, and every plan protects some throws and gives up others. Protect the deep part of the field, and there is more room underneath. Take away the short throws, and a deep one gets easier. The quarterback and the coaches know this, so the offense looks for the throw that this plan gives up.",
    ),
    principle(
      "The safeties tell",
      `<p>You can read the plan before the snap.</p>` +
        `<p>The safeties stand deepest, so how many are deep, and how they move at the snap, show the plan.</p>` +
        `<p>${hl("Every coverage protects some throws and gives up others. The safeties before the snap, and how they move at it, tell you which.")}</p>`,
      "How can you tell which plan it is? Look at the safeties. They are the deepest defenders, so how many of them stand deep before the snap, and how they move when the ball is snapped, show a lot about the plan. Here is the principle. Every coverage protects some throws and gives up others. The safeties before the snap, and how they move at it, tell you which. The rest of the session is a guide to what you will see.",
    ),

    rule(
      "Man, zone, Cover 0 and 1",
      figure(
        coverageDiagram("0") + coverageDiagram("1"),
        1,
        "Cover 0, then Cover 1.",
      ) +
        `<p><b>Man</b>: one receiver each. <b>Zone</b>: an area each. <b>Cover 0</b>: man, no deep safety, usually a blitz. <b>Cover 1</b>: man, one deep safety.</p>`,
      "Two ways to cover. In man coverage each defender follows one receiver, shown by the dotted lines. In zone coverage each defender holds an area. Cover zero is all man, with no deep safety, and it is usually paired with a blitz, as in the first picture: nobody is behind the defenders, so they bring extra rushers. Cover one is man with one deep safety, the free safety in the middle, who helps over the top. The number is the count of deep safeties.",
    ),
    rule(
      "Cover 2 and Cover 3",
      figure(
        coverageDiagram("2") + coverageDiagram("3"),
        2,
        "Cover 2, then Cover 3.",
      ) +
        `<p><b>Cover 2</b>: two deep halves, five underneath. <b>Cover 3</b>: three deep thirds, four underneath.</p>`,
      "Now two zone coverages. In Cover two, two safeties split the deep field into halves. The corners take the flats, the short areas near the sidelines, and five defenders play underneath. In Cover three, three defenders cover the deep field in thirds: the two corners and a safety in the middle. That leaves four underneath. So Cover two has more defenders short, and a gap in the deep middle. Cover three has more defenders deep, and more ground for each short defender.",
    ),
    rule(
      "Cover 4 and Cover 6",
      figure(
        coverageDiagram("4") + coverageDiagram("6"),
        3,
        "Cover 4, then Cover 6.",
      ) +
        `<p><b>Cover 4</b>, or quarters: four deep. <b>Cover 6</b>: quarters to one side, Cover 2 to the other.</p>`,
      "Two more. Cover four is called quarters: four defenders split the deep field in quarters, the two corners and the two safeties, and the safeties watch the inside receivers. It protects deep well, and leaves three underneath. Cover six is a mix: quarters to one side of the field, and Cover two, with a half, to the other side. A defense can pick the side where it wants the extra protection. That is why Cover six has the three deep defenders you see.",
    ),
    rule(
      "One deep or two",
      figure(
        defenseDiagram({
          offense: UNDER,
          defense: ALIGNMENTS.light,
          paths: [SLIDE, DROP],
          title: "at the snap",
        }),
        4,
        "Two deep before the snap, one deep after.",
      ) +
        `<p><b>One</b> deep safety, middle closed: Cover 1 or 3. <b>Two</b>, middle open: 2, 4 or 6.</p>` +
        `<p><b>Disguise</b>: show one shell, then rotate at the snap.</p>`,
      "Here is the quick test. One deep safety, in the middle, points to Cover one or Cover three. Two deep safeties, with the middle open, point to Cover two, four or six. But defenses disguise. They show one shell and rotate at the snap. In the picture, two safeties stand deep before the snap. At the snap the one on the left slides to the middle, and the one on the right drops toward the line. Two deep became one deep, so look again after the snap.",
    ),
    rule(
      "Pattern match",
      `<p><b>Pattern-match zone</b>: zone that turns into man once the routes declare.</p>` +
        `<p>A defender holds his area until a receiver breaks into it. Then he runs with that receiver.</p>` +
        `<p>So a zone look is not always zone: the routes decide.</p>`,
      "One more idea, because it explains why a coverage can look like zone and play like man. In a pattern-match zone, each defender starts with an area, as in any zone. But once the receivers run their routes and declare where they are going, the defender matches the receiver who enters his area, and runs with him, as in man coverage. So the label you give a coverage before the snap is only a first guess. The routes decide what it turns into.",
    ),

    example(
      "Third and 14 against Seattle",
      `<p>29 Nov, second quarter, 4:22 left, third and 14. Seattle's Sam Darnold threw a 56-yard touchdown to Jaxon Smith-Njigba against the 49ers.</p>` +
        `<p>Which coverage it was is not on record here, so we leave it unnamed.</p>` +
        `<p>Ask what any coverage must protect on third and 14: the throws past the line to gain.</p>`,
      "On the twenty-ninth of November, in the second quarter with four twenty-two left, Seattle faced third and fourteen against the Forty-Niners. Sam Darnold threw a fifty-six-yard touchdown to Jaxon Smith in-jig-buh. Which coverage it was is not on record here, so we leave it unnamed. Use it for a question that applies to any coverage. On third and fourteen, the offense needs fourteen yards. A defense can give up a short catch if it tackles him short, so what it must protect is the throws past the line to gain.",
    ),
    example(
      "Suppose: same routes",
      figure(
        coverageDiagram("2", { routes: ROUTES }) +
          coverageDiagram("3", { routes: ROUTES }),
        5,
        "The same routes: Cover 2, then 3.",
      ) +
        `<p>Cover 2: the seam splits the safeties. Cover 3: a safety closes it, but four cover the short areas. <span class="small">Our drawing.</span></p>`,
      "Now a case we draw ourselves, so treat it as a supposition. The same two routes go against two coverages: a seam up the middle from the tight end, and a short out to the flat from the receiver on the right. Against Cover two, the seam runs between the two safeties, who each have a half. Against Cover three, a safety waits in the middle, so the seam is protected. But with only four defenders underneath, each has more ground to cover. Each coverage protects one throw, and gives up another.",
    ),
    example(
      "Watch for",
      env(
        "note",
        "In the next 49ers game, count the deep safeties before the snap. Then count them again two seconds after it.",
        { label: "Watch for" },
      ),
      "One thing to look for in the next Forty-Niners game. Before the snap, count the deep safeties: one or two? Then, about two seconds after the snap, count them again. If the number changed, the defense disguised its coverage, and you have just seen what the quarterback was trying to read. If it did not change, the shell was honest. Either way, you are now reading the safeties the way the quarterback does.",
    ),

    questionSlide({
      id: "nfl10-one-deep",
      heading: "One deep safety",
      figure: defenseDiagram({
        offense: lookFormation({
          backfield: "shotgun",
          set: "3x1",
          mirror: true,
        }),
        defense: coverageShell("1").defense,
      }),
      stem: "Before the snap, one safety stands deep in the middle. Which coverages does that point to?",
      options: ["Cover 1 or Cover 3", "Cover 2, 4 or 6", "Cover 0 only"],
      answer: 0,
      why: "One deep safety, with the middle closed, points to Cover 1 or Cover 3. Two deep safeties, with the middle open, point to Cover 2, 4 or 6. Cover 0 has no deep safety.",
      say: "Look at the picture. Before the snap, one safety stands deep in the middle. Which coverages does that point to? Tap the answer you think is right.",
      teaches: heading("Rules", "One deep or two"),
    }),
    questionSlide({
      id: "nfl10-count-the-zones",
      heading: "Cover 3",
      stem: "A defense plays Cover 3. How many defenders are deep, and how many are underneath?",
      options: [
        "Two deep, five underneath",
        "Three deep, four underneath",
        "Four deep, three underneath",
      ],
      answer: 1,
      why: "Cover 3 splits the deep field in thirds, so three are deep and four are underneath. Two deep with five underneath is Cover 2, and four deep with three underneath is Cover 4.",
      say: "A defense plays Cover three. How many defenders are deep, and how many are underneath? Tap the answer you think is right.",
      teaches: heading("Rules", "Cover 2 and Cover 3"),
    }),
    questionSlide({
      id: "nfl10-cover-6",
      heading: "Cover 6",
      stem: "Cover 6 plays quarters to one side of the field. What does it play to the other side?",
      options: ["Cover 3", "Cover 0", "Cover 2"],
      answer: 2,
      why: "Cover 6 is a mix: quarters, as in Cover 4, to one side, and Cover 2, with a half, to the other.",
      say: "Cover six plays quarters to one side of the field. What does it play to the other side? Tap the answer you think is right.",
      teaches: heading("Rules", "Cover 4 and Cover 6"),
    }),
    questionSlide({
      id: "nfl10-all-man",
      heading: "Man coverage",
      stem: "Each defender follows one receiver, and no safety stands deep. Which coverage is it?",
      options: ["Cover 0", "Cover 1", "Cover 2"],
      answer: 0,
      why: "Man coverage with no deep safety is Cover 0, usually with a blitz. Cover 1 is man with one deep safety, and Cover 2 is zone.",
      say: "Each defender follows one receiver, and no safety stands deep. Which coverage is it? Tap the answer you think is right.",
      teaches: heading("Rules", "Man, zone, Cover 0 and 1"),
    }),
    questionSlide({
      id: "nfl10-third-and-14",
      heading: "Third and 14",
      stem: "It is third and 14. Which throws must a coverage protect most?",
      options: [
        "Every throw to the flat",
        "Only throws behind the line",
        "The throws past 14 yards",
      ],
      answer: 2,
      why: "The offense needs 14 yards, so a defense can give up a short catch if it tackles him short of the line to gain. The throws past the line to gain are the ones to protect.",
      say: "It is third and fourteen. Which throws must a coverage protect most? Tap the answer you think is right.",
      teaches: heading("Cases", "Third and 14 against Seattle"),
    }),
  ],
};

export default deck;
