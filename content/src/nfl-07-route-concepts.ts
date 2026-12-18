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
import { CHARTS, concept, routeChart } from "./nfl/route-concepts";

/**
 * Session 7 of the NFL course: route concepts. Principle: receivers run in groups built to put
 * one defender in a bind, with two routes at two depths (high and low) or two routes on either
 * side of him (inside and outside). Rules: the eight basic routes, smash and flood, mesh and
 * drive, dagger and Yankee, and the defender each one targets. Cases: Yankee as a drawn
 * Shanahan-style shot, two concepts drawn against a zone, and one thing to watch for. The
 * concepts are common football knowledge, and no real 2026 play is claimed: the research note of
 * 18 December 2026 has none. This course has no fact ledger, as the person chose.
 */

/** The flat and the deep area of a zone defense, to the right, behind a drawn concept. */
const FLAT = {
  x: 262,
  dy: -70,
  w: 84,
  h: 64,
  label: "flat",
  tone: "amber",
} as const;
const DEEP = {
  x: 196,
  dy: -108,
  w: 162,
  h: 38,
  label: "deep half",
  tone: "blue",
} as const;

const deck: DeckSource = {
  id: "nfl-07-route-concepts",
  version: 1,
  title: "Route concepts",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 7 of 16. Receivers run in groups built to put one defender in a bind: the eight basic routes, smash, flood, mesh, drive, dagger and Yankee, and the defender each one targets. The 49ers facts are as of 18 December 2026.",
      "Welcome to session seven of sixteen, on route concepts. Session six showed how a fake sets up a throw. This session shows what the receivers do once the quarterback has the ball: they run in groups. We cover the eight basic routes, six concepts built from them, and, for each one, the defender it is aimed at. The Forty-Niners facts are as of the eighteenth of December, twenty twenty-six. First the principle, then the rules, then the cases. Five questions close the session.",
    ),

    principle(
      "Routes work in groups",
      `<p>One receiver on one route is easy to cover.</p>` +
        `<p>So the offense sends receivers in <b>groups</b>, with routes built to work together.</p>` +
        `<p>The aim of the group is one defender.</p>`,
      "Here is the idea behind this session. One receiver running one route is easy to cover. The defender just stays with him. So the offense sends its receivers in groups, with routes that are built to work together, and the aim of each group is a single defender. The quarterback does not have to guess where to throw. He watches that one defender, and throws to the route that the defender cannot cover. This session teaches the groups, and whom each one is aimed at.",
    ),
    principle(
      "One defender in a bind",
      `<p><b>High and low</b>: two routes at two depths.</p>` +
        `<p><b>Inside and outside</b>: two routes on either side of him.</p>` +
        `<p>${hl("Receivers run in groups built to put one defender in a bind: two routes at two depths, or two routes on either side of him.")}</p>`,
      "There are two ways to put a defender in a bind. The first is high and low: two routes at two different depths, one in front of him and one behind. If he covers the short one, the deep one is open, and the other way round. The second is inside and outside: two routes on either side of him, so that whichever way he leans, the other is free. So receivers run in groups built to put one defender in a bind: two routes at two depths, or two routes on either side of him.",
    ),

    rule(
      "The routes",
      figure(
        routeChart(CHARTS[0] ?? []) + routeChart(CHARTS[1] ?? []),
        1,
        "The eight basic routes, four at a time.",
      ) +
        `<p>Flat, slant, out, hitch; dig, corner, post, go.</p>` +
        `<p class="small">Teams number and name them differently.</p>`,
      "First, the alphabet. Eight basic routes. The flat is a short run to the sideline. The slant is a quick diagonal toward the middle. The out goes up, then turns sharply to the sideline. The hitch goes up about five yards and comes back toward the quarterback. The dig goes up about ten yards, then across the field. The corner goes up, then angles toward the corner of the field. The post angles toward the goal post. And the go goes straight up the field. Teams number and name these differently, so these are the common names.",
    ),
    rule(
      "Smash and flood",
      figure(concept("smash") + concept("flood"), 2, "Smash, then flood.") +
        `<p><b>Smash</b>: hitch and corner, high and low on the <b>cornerback</b>.</p>` +
        `<p><b>Flood</b>: three depths, too much for the <b>flat defender</b>.</p>`,
      "Two concepts to one side. Smash is a hitch by the outside receiver and a corner route by the inside one, behind it. That is high and low on the cornerback, the ringed defender. If he sits on the hitch, the corner is open behind him, and if he goes deep, the hitch is open. Flood sends three receivers to the same side at three depths: a flat, an out, and a deep route. The one defender responsible for the flat and the corner, the ringed one, cannot cover all three.",
    ),
    rule(
      "Mesh and drive",
      figure(concept("mesh") + concept("drive"), 3, "Mesh, then drive.") +
        `<p><b>Mesh</b>: crossers pass close, and men must <b>trail</b>.</p>` +
        `<p><b>Drive</b>: a cross and a dig over it, for a <b>linebacker</b>.</p>`,
      "Now two concepts that cross the field. In mesh, two receivers run shallow routes in opposite directions and pass very close to each other, as in the top picture. Against man coverage, their defenders have to trail them, and the defenders can run into each other. That is why mesh is hard on man coverage. In drive, a shallow crossing route is joined by a dig over it, deeper. The linebacker, ringed, has two receivers to look at: if he drops with the dig, the shallow one is free.",
    ),
    rule(
      "Dagger and Yankee",
      figure(concept("dagger"), 4, "Dagger: a seam, and a dig under it.") +
        `<p><b>Dagger</b>: a seam route clears the middle; a dig runs under it, against the middle safety and the hook defenders.</p>` +
        `<p><b>Yankee</b>: off play action, a deep post from one side and a deep crossing route from the other, against the deep safety, with extra blockers kept in.</p>`,
      "Two deeper concepts. In dagger, one receiver runs a seam route, straight up the middle, deep. That pulls the deep defenders up the field, and clears the middle. A second receiver cuts a dig, a route across the field, under the seam. The targets, ringed, are the middle safety and the hook defenders, the linebackers. In Yankee, which we see in the cases, a deep post comes from one side and a deep crossing route from the other, off a play fake, against the deep safety, with extra blockers kept in to protect the throw.",
    ),
    rule(
      "Find the target",
      table(
        1,
        "Each concept and the defender it targets.",
        ["Concept", "Target"],
        [
          ["Smash", "the cornerback"],
          ["Flood", "the flat or corner defender"],
          ["Mesh", "man defenders who must trail"],
          ["Drive", "a linebacker"],
          ["Dagger", "the middle safety and the hook defenders"],
          ["Yankee", "the deep safety"],
        ],
      ),
      "Here is the whole list in one place, because this is the skill to take away. For each concept, name the defender it is aimed at. Smash: the cornerback. Flood: the defender who has the flat or the corner on that side. Mesh: the man defenders, who must trail the crossing receivers. Drive: a linebacker. Dagger: the middle safety and the hook defenders. Yankee: the deep safety. If you can find that one defender on a pass play, you can see why the play was designed, and where the ball is going.",
    ),

    example(
      "Yankee, a shot play",
      figure(
        concept("yankee"),
        5,
        "A drawn Yankee: a deep post and a deep cross.",
      ) +
        `<p>A <b>shot play</b> goes deep, off a run fake.</p>` +
        `<p>Offenses in the Shanahan style are known for Yankee: the fake, the tight end kept in to block, and two deep routes at the deep safety.</p>` +
        `<p class="small">Our drawing, not a 49ers play.</p>`,
      "Here is a case we draw ourselves, so treat it as a supposition. A shot play is a throw that goes deep, called off a run fake. Offenses in the Shanahan style are known for the Yankee concept. In the picture, the back fakes a run, the tight end stays in to block, and two receivers run deep: a post from the right and a crossing route from the left. Both are aimed at the ringed deep safety, who is the only defender who can cover both. We are not claiming that any real play was a Yankee, only showing how the idea is built.",
    ),
    example(
      "Against a zone",
      figure(
        concept("smash", { zones: [FLAT, DEEP], ring: false, title: "" }) +
          concept("flood", { zones: [FLAT, DEEP], ring: false, title: "" }),
        6,
        "Smash, then flood, against a zone: areas, not men.",
      ) +
        `<p><b>Smash</b>: a corner route between the flat and the deep half. <b>Flood</b>: three routes, one flat defender.</p>`,
      "Another case that we draw ourselves. Suppose the defense plays zone, so each defender covers an area, here shaded: the flat near the sideline, and the deep half. Against that zone, smash puts the corner route in the space between the two areas, behind the defender in the flat and in front of the deep half. The hitch is underneath. Flood puts a flat, an out and a deep route into the area of a single flat defender. Either way, the concept does not beat a defender by speed. It beats him by giving him two jobs.",
    ),
    example(
      "Watch for",
      env(
        "note",
        "In the next 49ers game, on a pass, find the one defender with two receivers near him.",
        { label: "Watch for" },
      ),
      "One thing to look for in the next Forty-Niners game. On a pass play, once the receivers have started their routes, look for the one defender who has two receivers near him. Maybe one in front of him and one behind, or one on each side. That is the defender the play was built for. Watch what he does. If he picks one receiver, the quarterback should throw to the other. You will not see it every time, but once you look for the bind, the play starts to make sense.",
    ),

    questionSlide({
      id: "nfl7-whose-bind",
      heading: "Whose bind?",
      figure: concept("smash trips", { ring: false, title: "" }),
      stem: "A hitch, and a corner route behind it. Which defender are these two routes aimed at?",
      options: ["The cornerback", "The middle linebacker", "The deep safety"],
      answer: 0,
      why: "A hitch outside with a corner route behind it is smash: high and low on the cornerback. If he stays under the hitch, the corner is open behind him.",
      say: "Look at the picture. A hitch, and a corner route behind it. Which defender are these two routes aimed at? Tap the answer you think is right.",
      teaches: heading("Rules", "Smash and flood"),
    }),
    questionSlide({
      id: "nfl7-name-the-cross",
      heading: "Name the concept",
      figure: concept("mesh trips", { ring: false, title: "" }),
      stem: "Two receivers cross at shallow depth, passing close to each other. What is this concept?",
      options: ["Drive", "Dagger", "Smash", "Mesh"],
      answer: 3,
      why: "Two shallow crossers who pass close are mesh. Drive has a dig over one shallow cross, dagger a dig under a seam, and smash a hitch with a corner behind it.",
      say: "Look at the picture. Two receivers cross at shallow depth, passing close to each other. What is this concept? Tap the answer you think is right.",
      teaches: heading("Rules", "Mesh and drive"),
    }),
    questionSlide({
      id: "nfl7-middle-safety",
      heading: "Who is he reading?",
      stem: "The quarterback is reading the middle safety and the hook defenders. Which concept is he running?",
      options: ["Flood, to the flat", "Dagger", "Smash, high and low"],
      answer: 1,
      why: "Dagger is aimed at the middle safety and the hook defenders: a seam route clears the middle, and a dig comes in under it. Smash targets the cornerback, and flood the flat or corner defender.",
      say: "The quarterback is reading the middle safety and the hook defenders. Which concept is he running? Tap the answer you think is right.",
      teaches: heading("Rules", "Dagger and Yankee"),
    }),
    questionSlide({
      id: "nfl7-who-drive",
      heading: "A linebacker",
      stem: "The quarterback is reading a linebacker. Which of these concepts is built for that?",
      options: ["Smash", "Drive", "Flood"],
      answer: 1,
      why: "Drive targets a linebacker: a shallow cross, and a dig over it. Smash targets the cornerback, and flood the flat or corner defender.",
      say: "The quarterback is reading a linebacker. Which of these concepts is built for that? Tap the answer you think is right.",
      teaches: heading("Rules", "Find the target"),
    }),
    questionSlide({
      id: "nfl7-yankee-target",
      heading: "The shot",
      stem: "Off play action, a deep post from one side and a deep crossing route from the other. Which defender is the target?",
      options: [
        "A linebacker",
        "The nickel back",
        "The deep safety",
        "The cornerback",
      ],
      answer: 2,
      why: "That is Yankee: two deep routes from opposite sides, aimed at the deep safety, with the tight end or another blocker kept in to protect the throw.",
      say: "Off play action, a deep post from one side and a deep crossing route from the other. Which defender is the target? Tap the answer you think is right.",
      teaches: heading("Cases", "Yankee, a shot play"),
    }),
  ],
};

export default deck;
