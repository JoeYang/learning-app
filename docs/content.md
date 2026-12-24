# Content

This page is about the folder `content/`: what is in it, how it is tested, and what a machine needs to build and test it. The format of an item is in [content-format.md](content-format.md), and the code that builds one is in [kits.md](kits.md).

## Prerequisites

- **JDK 25 or newer.** The content tests compile and run the Java that the decks show. `javac` is found in `JAVA_HOME/bin` first, then on the `PATH`. A machine with no JDK, or a JDK older than 25, **fails** the content tests with a message that names JDK 25. They never skip.
- **uv**, for narrating a deck with the `edge-tts` engine (see [content-format.md](content-format.md)). It is needed only to build, not to test.

## The layout

```text
content/
  src/                  sources: what a person writes
    java/               the Java that the slides show, and a Check class for each session
    <id>.ts             the source of one deck (its default export is a DeckSource)
  test/                 the tests of the content (the `content` project of Vitest)
  tsconfig.json         type checks src and test
  vitest.config.ts      names the project `content`
  <id>/                 built items: manifest.json and index.html, as the app takes them
```

`npm test` runs the `content` project beside the packages (the root `vitest.config.ts` lists it), and `npm run typecheck` runs `tsc -p content`. The built folders `content/<id>/index.html` and `manifest.json` are generated: `.prettierignore` leaves them out and `.gitattributes` marks the page as binary, so git does not diff or merge it as text.

## How the Java is tested

`content/test/javac.ts` is the harness.

- `findJdk()` finds `javac` and needs major version 25 or newer.
- `compileTree(folder)` compiles every `.java` file under a folder with `javac --release 25 -Xlint:all -Werror` into a temp folder. A warning is an error, so a deprecated call fails. A failure throws the compiler's own message, which names the file and the line.
- `runMain(classes, className, { timeoutMs })` runs a class. An exit code other than 0 is reported with the output, and a class that does not end within the timeout is killed and reported.

- `checkClasses(root, files)` names the class of every file `Check.java` by its path under the root: `lowlatency/reuse/Check.java` is `lowlatency.reuse.Check`. A `Check.java` outside the root, or in no package, is an error.

`content/test/javac.test.ts` tests the harness on fixtures in a temp folder.

`content/test/java-tree.test.ts` tests the Java by itself: it compiles the whole of `content/src/java`, and runs every class named `Check` that `checkClasses` finds. So a package is tested from the commit that adds it, with no list to keep, and a tree with no `Check` fails. `content/src/course/java.ts` holds `JAVA_ROOT` and `javaSnippet` for every course.

## The snippet rule

Code on a slide comes only from a `// snippet:name` region of the Java, read with `snippet()` (see [kits.md](kits.md)). There is no `<code>` outside a block, and no Java punctuation in the words of a slide or a question. So a slide cannot show code that does not compile. `content/test/snippet-rule.ts` holds the rule: `snippetProblems(deck, regions, limits)` lists what breaks it, and `describeSnippets(decks, limits)` tests some decks against the regions of `content/src/java`. A course gives its own limits: the most lines of a block, the most columns of a line, and the most blocks in a deck. A course that is not about Java also names the files that it quotes (`describeSnippets(decks, limits, files)`), and may allow short inline code, for names in a sentence, with `maxInline`, the most characters of one. `snippet-rule.test.ts` tests the rule on made-up decks, each way of breaking it included.

## Building a narrated deck

With `uv` installed and the network available (the text of the slides goes to Microsoft's speech service):

```text
npm run build-item -- content/src/java-low-latency-04-reuse.ts
npm run check-item content/java-low-latency-04-reuse
```

`--voice` is not needed: the source names the voice, which is the same for every course (`content/src/course/steps.ts`).

## The Agent SDK course

The topic `agent-sdk` (`content/topics/agent-sdk.json`, a phone topic) is a course of ten narrated decks on the ideas behind the Claude Agent SDK: concepts and principles, with almost no code. All ten parts are written, about 8 to 9 minutes each; the topic lists them in four phases named by design questions (should it act, what can it touch, what does it know, can you trust it in production).

**Every part has the same shape**, which the person asked for after the Java decks:

1. **Principle**: why the idea exists, the reasoning (about 2 slides).
2. **Rules**: how to understand the idea and how to use it (about 5 slides).
3. **Cases**: precedents and worked examples (about 3 slides). One running example, an on-call assistant that triages an alert, grows through all ten parts.
4. **Five questions**, after all the teaching. Each tests a rule or a case of this deck, and names its slide with `teaches`, so the app links a miss to "Look again: slide N". There is no warm-up question, and no question on anything the deck does not teach.

The step is part of the heading of each teaching slide ("Rules · The ladder"), made by the helpers `principle`, `rule` and `example` of `content/src/course/steps.ts`, which also holds the engine (`edge-tts`) and the voice (`en-GB-RyanNeural`). Every course shares that file; `content/src/agent-sdk/common.ts` passes it on and adds the track name. `heading(step, title)` gives the heading for a question's `teaches`.

| #   | Id                           | Subject                                   |
| --- | ---------------------------- | ----------------------------------------- |
| 1   | `agent-sdk-01-when-to-build` | When to build an agent, and how to choose |

Where things live:

- `content/src/agent-sdk-<nn>-<name>.ts` is the source of a part; `content/src/agent-sdk/parts.ts` lists the written parts in order.
- `content/src/agent-sdk/sources.md` (Part 1) and `sources-<nn>-<mm>.md` (the parts written together) are the fact ledger: every fact on a slide, with the quote and the page it comes from. A fact with no row does not go on a slide. Before a part is shown, a second agent checks it against the ledger and the live pages.

`content/test/course-shape.ts` holds the checks of a course as `describeCourse`, so that every course is held to the same shape, and `agent-sdk.test.ts` runs them for this one. For each part: the deck validates; its id, track and voice; it opens with its title and asks nothing before it teaches; its teaching slides go principle, rules, cases, with each step present; it ends with exactly five questions on slides, each with `teaches` (a part may also carry `check` questions that no slide shows, which the check at the end of a session asks); the topic lists the parts in order, with any `extras` (items of the topic that are not parts, such as a lab) each right after the part it names. For a built folder: it matches its source (its manifest holds the questions of the slides, then the `check` questions of the source, no others; `manifestQuestionsOf` gives that list), every question has its `slide`, and it is no longer than the screen of the topic allows (10 minutes for a phone topic, 45 for a desktop one: a course names its `screen`, and the phone is the default). A built folder must also match the prompts of its source, carry a voice clip for every slide that has a `say` (a question slide has none, and is not spoken), and be under `ITEM_MAX_BYTES`.

## The trading algorithms course

The topic `trading-algos` (`content/topics/trading-algos.json`, a phone topic) is a course of narrated decks on how trading algorithms think: why a big order needs one, how execution algorithms work it, how strategies trade for profit, and how you know an algo works and stays inside the rules. All 14 sessions are written.

Every session has the shape of a course, as "The Agent SDK course" describes it: principle, rules, cases, then five questions that each name their slide. `trading-algos.test.ts` runs `describeCourse` on it. The maths is arithmetic only, and a session has at most one short block of pseudo-code. One running example runs through all the sessions: a parent order to buy 400,000 shares of ACME, a made-up stock.

| #   | Id                               | Subject                                     |
| --- | -------------------------------- | ------------------------------------------- |
| 1   | `trading-algos-01-the-problem`   | The problem an algo solves                  |
| 2   | `trading-algos-02-order-book`    | The order book                              |
| 3   | `trading-algos-03-twap-vwap`     | TWAP and VWAP: trade on a schedule          |
| 4   | `trading-algos-04-participation` | Participation: follow the volume            |
| 5   | `trading-algos-05-shortfall`     | Implementation shortfall: how urgent is it? |
| 6   | `trading-algos-06-post-or-cross` | Placing the child order: post or cross?     |
| 7   | `trading-algos-07-routing`       | Finding liquidity: routing and dark pools   |
| 8   | `trading-algos-08-market-making` | Market making: earn the spread              |
| 9   | `trading-algos-09-speed`         | Why speed pays                              |
| 10  | `trading-algos-10-arbitrage`     | Arbitrage: one thing, two prices            |
| 11  | `trading-algos-11-signals`       | Signals: momentum and mean reversion        |
| 12  | `trading-algos-12-backtests`     | Backtests, and how they lie                 |
| 13  | `trading-algos-13-measuring`     | Measuring execution                         |
| 14  | `trading-algos-14-the-line`      | The line: what an algo may not do           |

Where things live:

- `content/src/trading-algos-<nn>-<name>.ts` is the source of a session; `content/src/trading-algos/parts.ts` lists the written sessions in order, and `common.ts` holds the track name.
- `content/src/trading-algos/sources-<nn>-<mm>.md` are the fact ledgers. A statement on a slide is one of three kinds: a sourced fact (a number, a date, a name, what happened in an incident), with its quote and its source; common practice, which carries no specific number or name; or the course's own story and view, which the slide marks ("Suppose", "A rule of thumb of ours"). Before a session is shown, a second agent checks it against the ledger and the sources.

## The trading system controls course

The topic `trading-controls` (`content/topics/trading-controls.json`, a phone topic) is a course of narrated decks on the controls that keep an automated trading system from doing harm: how systems fail, the checks and limits on orders, the kill switch, state, data and releases, and the safeguards of exchanges and regulators. All 13 sessions are written.

Every session has the shape of a course, as "The Agent SDK course" describes it: principle, rules, cases, then five questions that each name their slide. `trading-controls.test.ts` runs `describeCourse` on it. The maths is arithmetic only, and a session has at most one short block of pseudo-code. One running example runs through all the sessions, "the bad morning": a new release sends orders for ACME, a made-up stock, in a loop at the open. Real incidents are the precedents, and each belongs to one session.

| #   | Id                                     | Subject                                  |
| --- | -------------------------------------- | ---------------------------------------- |
| 1   | `trading-controls-01-why-controls`     | Why controls exist                       |
| 2   | `trading-controls-02-how-systems-fail` | How trading systems fail                 |
| 3   | `trading-controls-03-order-checks`     | Checks on each order                     |
| 4   | `trading-controls-04-sum-limits`       | Limits on the sum                        |
| 5   | `trading-controls-05-speed-limits`     | Limits on speed                          |
| 6   | `trading-controls-06-kill-switch`      | The kill switch                          |
| 7   | `trading-controls-07-own-state`        | Knowing your own state                   |
| 8   | `trading-controls-08-inputs`           | Trusting the inputs                      |
| 9   | `trading-controls-09-change`           | Change is the biggest risk               |
| 10  | `trading-controls-10-watching`         | Watching: alerts and people              |
| 11  | `trading-controls-11-exchange`         | The exchange's own safeguards            |
| 12  | `trading-controls-12-rule-book`        | The rule book                            |
| 13  | `trading-controls-13-design-review`    | Design review: the bad morning, replayed |

Where things live:

- `content/src/trading-controls-<nn>-<name>.ts` is the source of a session; `content/src/trading-controls/parts.ts` lists the written sessions in order, and `common.ts` holds the track name.
- `content/src/trading-controls/sources-<nn>-<mm>.md` are the fact ledgers. A statement on a slide is one of three kinds: a sourced fact (a number, a date, a name, what happened in an incident), with its quote and its source; common practice, which carries no specific number or name; or the course's own story and view, which the slide marks ("Suppose", "A rule of thumb of ours"). Before a session is shown, a second agent checks it against the ledger and the sources.

## The Java course

The topic `java-low-latency` (`content/topics/java-low-latency.json`, a phone topic) is a course of narrated decks on building a low-latency trading path in Java: where the time goes, keeping the collector out of the way, sharing work between threads without waiting, keeping the JVM predictable, proving the whole path, what everyday tools such as a hash map cost on it, how to store orders, prices and symbols, how to stay fast from the first order to the last, how to send, record and replay what happened, and how to find out why an order was late. It is written for Java 25. All 27 sessions are written. Sessions 1 to 13 follow the path; from 14 on, each takes one tool or one structure and what it costs there.

Every session has the shape of a course, as "The Agent SDK course" describes it: principle, rules, cases, then five questions that each name their slide. `java-low-latency.test.ts` runs `describeCourse` on it, and `describeSnippets` with the limits of a phone: a block of code is 12 lines of 36 columns at most, and a deck shows two blocks at most. One running example runs through all the sessions: the path of a market-data tick through the algo engine and the gateway to an order on the wire, with a made-up budget of 20 microseconds that every session charges its idea against.

| #   | Id                                         | Subject                           |
| --- | ------------------------------------------ | --------------------------------- |
| 1   | `java-low-latency-01-latency-distribution` | Latency is a distribution         |
| 2   | `java-low-latency-02-mechanical-sympathy`  | Mechanical sympathy               |
| 3   | `java-low-latency-03-garbage`              | Why garbage hurts                 |
| 4   | `java-low-latency-04-reuse`                | Reuse, don't allocate             |
| 5   | `java-low-latency-05-bytes`                | Bytes, not objects                |
| 6   | `java-low-latency-06-ordering`             | What a thread may assume          |
| 7   | `java-low-latency-07-one-writer`           | One writer, and the ring buffer   |
| 8   | `java-low-latency-08-cores`                | Threads, cores and the machine    |
| 9   | `java-low-latency-09-jit`                  | The JIT: warm-up and dispatch     |
| 10  | `java-low-latency-10-pauses`               | Pauses that are not the collector |
| 11  | `java-low-latency-11-network`              | The network edge                  |
| 12  | `java-low-latency-12-deterministic-core`   | A deterministic core              |
| 13  | `java-low-latency-13-proving-it`           | Proving it                        |
| 14  | `java-low-latency-14-hashmap`              | The HashMap on the hot path       |
| 15  | `java-low-latency-15-hidden-allocations`   | Hidden allocations                |
| 16  | `java-low-latency-16-primitive-maps`       | Inside a primitive map            |
| 17  | `java-low-latency-17-object-size`          | How big is an order?              |
| 18  | `java-low-latency-18-price-ladder`         | The price is the index            |
| 19  | `java-low-latency-19-symbols-and-ids`      | Symbols and ids                   |
| 20  | `java-low-latency-20-warm-up`              | Warm before the open              |
| 21  | `java-low-latency-21-choosing-a-collector` | Choosing a collector              |
| 22  | `java-low-latency-22-snapshots`            | Change by swapping                |
| 23  | `java-low-latency-23-sbe-and-fix`          | Messages that grow                |
| 24  | `java-low-latency-24-journal`              | The journal                       |
| 25  | `java-low-latency-25-determinism-leaks`    | When a replay comes out different |
| 26  | `java-low-latency-26-clocks`               | Two clocks, two questions         |
| 27  | `java-low-latency-27-finding-the-cause`    | From alert to cause               |

Where things live:

- `content/src/java-low-latency-<nn>-<name>.ts` is the source of a session; `content/src/java-low-latency/parts.ts` lists the written sessions in order, and `common.ts` holds the track name.
- `content/src/java/lowlatency/<package>/` is the Java of one session: the classes whose `// snippet:` regions its slides show, and a `Check` that runs every behaviour the slides state about the code. It uses the JDK alone, with no library.
- `content/src/java-low-latency/sources-<nn>-<mm>.md` are the fact ledgers. A statement on a slide is one of three kinds: a sourced fact (what a Java release does, a JEP, a library's design, a measured number), with its quote and its source; common practice, which carries no specific number, version or name; or the course's own story and view, which the slide marks ("Suppose", "Our guidance"). Before a session is shown, a second agent checks it against the ledger, the sources and the running Java.

## The NFL course

The topic `nfl` (`content/topics/nfl.json`, a phone topic) is a course of narrated decks to watch the NFL like a coach: who is on the field and where they line up, how runs and passes are built, what the defense is doing, how a quarterback reads it, and why a play is called. It is planned as 16 sessions in 6 phases, with the 2026 San Francisco 49ers as the running example. Only the written sessions are in the topic, so far sessions 1 to 4 (session 2 was the pilot).

Every session has the shape of a course, as "The Agent SDK course" describes it: principle, rules, cases, then five questions that each name their slide. The last case slide is "Watch for": one thing to look for in the next 49ers game, which no question tests. `nfl.test.ts` runs `describeCourse` on it.

**This course has no fact ledger**, because the person chose to go without ("dont need to be so precise"). The football concepts are written from sound knowledge. The 2026 specifics (names, numbers, games) come only from one dated research note, and a deck does not state a detail that the note does not have: it describes the idea in general. The title slide of a deck gives the date of those facts. In the narration the team is "Forty-Niners", and a hard name is respelled.

| #   | Id                         | Subject                           |
| --- | -------------------------- | --------------------------------- |
| 1   | `nfl-01-down-and-distance` | Down, distance and the scoreboard |
| 2   | `nfl-02-personnel`         | Personnel: who is on the field    |
| 3   | `nfl-03-formations`        | Formations: where they line up    |
| 4   | `nfl-04-motion`            | Motion and shifts                 |

Where things live:

- `content/src/nfl-<nn>-<name>.ts` is the source of a session; `content/src/nfl/parts.ts` lists the written sessions in order, and `common.ts` holds the track name.
- `content/src/nfl/diagrams.ts` draws every figure of the course as inline SVG from data: a field strip with the line of scrimmage, offensive players as circles (the center a square), defenders as X marks, and a strip of the five boxes of a personnel code. Arrows are paths with a head drawn as a small triangle, dashed for motion before the snap and solid for a path; an arrow starts at a named player, offense or defense, and the `aria-label` says what each one does. Beside the plain code, a look is named as a coach names it: where the quarterback and the backs stand (under center, shotgun or pistol; an I, offset or split backfield, or none) and the receiver set (pro, 2x2, 3x1, bunch, stack or empty); a mix that has no 11 is refused. A look can have tight splits (receivers closer to the ball) and can be turned around, and the defense can be shaded toward a side; `strength` counts the receivers on each side the way the course teaches it, tight ends and backs split wide included, with a tie going to the tight end's side. A drawing can carry a title in its corner and shaded zones with a name in them ("strong side", "space"); `backfieldPanels` draws up to three backfields side by side, from the same spots as the looks. `yardStrip` draws a strip of the field to scale for session 1: yard lines, the numbers as a field is numbered, the line of scrimmage and the line to gain, marks with an arrow from the scrimmage line, and the zones (backed up, red zone, goal line). An offense comes from a code such as "21", a defense from "base", "nickel" or "dime", and the `aria-label` is written from the same data, so a picture cannot disagree with its words. A drawing has no `id` and no `<marker>` and sets its colours inline, because a deck is one document. `content/test/nfl-diagrams.test.ts` tests it: every player is inside the view box and apart from the others, an offense has 11 with at least 7 on the line and at most 4 off it, in every named look as well, a defense has 11 with 4, 5 or 6 defensive backs, an arrow starts at its player and stays in the view box, a yard strip is numbered and to scale, and labels are escaped.
- Beyond arrows with a head, `diagrams.ts` draws a block: an arrow with `to` names a defender, and its line ends in a short bar just outside him (`data-arrow="block"`), after any `via` points, as a pulling lineman's path bends. `dotted` draws a fake or a step after another, and `label` puts a word at the tip. `rings` circles the defender a play is aimed at, `tags` names a player ("MIKE"), and `room` adds space above the line of scrimmage, with the defense farther back, so a block has room to show. The `aria-label` says what a bar and a dotted line mean, and which defender is ringed. `content/test/nfl-blocks.test.ts` tests it: a block starts at an offensive player, ends at a defender, and is refused when there is no room to draw it.
- `omit` leaves roles out of a drawing ("CB", "S", "WR") to show only the part of the formation a play is about; the picture then starts at the highest player left, and the `aria-label` says that only part is drawn.
- `content/src/course/svg.ts` holds the SVG pieces that the drawings of every course share, so a fix lands in all of them: `esc` for text in markup, `num` and `pt` for numbers to one decimal, `stroke` for the line of an arrow (it starts past its player, bends through its points and stops short of its tip) and `head` for the small triangle at the tip. `content/test/course-svg.test.ts` tests them.
- `content/src/nfl/offense-plays.ts` holds the plays of sessions 5 to 8 as `FieldSpec`s that `diagrams.ts` draws. `block` and `path` write an arrow in a line (a block names its defender and ends in a bar, a path ends in a head), `turn` turns a drawing left for right (the players, arrows, rings, tags and zones, and the defense's shade), and `gaps()` shades the lanes A to D along the line, or one lane marked "?" for a question. `content/test/nfl-offense-plays.test.ts` tests it.
- `RUN_PLAYS` in `offense-plays.ts` are the runs of session 5, drawn with the play to the right on a box (the line, the linebackers and the backs, with the receivers, corners and safeties left out): outside zone (three double teams, the center climbing to a linebacker), the back's three choices (bang, bend and bounce, labelled at their tips, with the first defender outside ringed), split zone (the fullback crossing to the backside end) and power (the backside guard pulling around the tight end). `run(name, { around })` draws one, turned if asked. The tests run on every play of `RUN_PLAYS` and `PASS_PLAYS`, as drawn and turned: a route starts at a receiver and never at a lineman, and the formation under the picture is whole.
- `PASS_PLAYS` in `content/src/nfl/pass-plays.ts` are the fake and the boot of session 6: the run look and the play action beside it (the back's dotted fake runs the same points as the run, and the quarterback rolls the other way), the second level of the defense stepping up, the boot with its three routes at three depths (the flat, a deep cross, a clear-out), the boot off outside zone, a naked boot (the backside end ringed, no one blocks him) and a boot with a pulling guard. `pass(name, { around })` draws one.
- `content/src/nfl/route-concepts.ts` draws session 7. `routeChart(names)` charts four routes at a time, each from its own receiver in a lane of its own and named under him: flat, slant, out and hitch in `CHARTS[0]`, then dig, corner, post and go. The line of scrimmage names itself on the right, or not at all, when a path crosses its name on the left.
- `concept(name, options)` draws one of the six concepts of session 7 (smash, flood, mesh, drive, dagger, Yankee) with its name in the corner and the defender it targets ringed. A question can turn a concept around, draw it against another defense, or leave the ring out, since the ring is the answer; a turned drawing keeps the nickel back where a shade puts him. The tests check what each concept is: smash a hitch with a corner behind it, flood three receivers at three depths to one side, mesh two shallow routes that cross, drive a dig over a shallow cross, dagger a dig under a seam, Yankee a deep post and a deep cross off a fake, with the tight end kept in.
- Two more concepts exist only for question pictures: `smash trips` (the hitch and the corner from a trips set on the left, with the inner receiver not running) and `mesh trips` (the single tight end and the inner receiver of a trips set cross). They are a different set and alignment from the teaching figures, so a question tests the concept on a new picture. `concept(name, { title: "" })` leaves out the name in the corner, which a question picture must not show.
- `content/src/nfl/protection.ts` draws session 8 on a shotgun box: `protect(name, { around, title })` draws a protection from `PROTECTIONS`. `count` is five blockers on five rushers (the center takes the middle linebacker, the fifth rusher, ringed); `mike` is the middle linebacker tagged "MIKE" and ringed, before anyone moves; `max protect` is seven blockers (the line, the tight end and the back) for five rushers; `hot route` is six rushers against five blockers, the sixth ringed and the receiver's hot route breaking toward the spot he left; `chip` is the tight end hitting the end with a dotted route after it; `tackle alone` is the left tackle, tagged "LT", with the edge rusher ringed and no help. The tests count the rushers against the blockers in each.
- Session 5, `nfl-05-run-blocking` (ids `nfl5-<slug>`), is the first of the phase "How does a run play work?". Its figures are `gaps()` and the `RUN_PLAYS` (outside zone, the back's three choices, split zone, power, a drawn cutback); its question pictures are new drawings, not the teaching figures: a trap, with a pulling guard, and one gap marked "?" on an I formation with a tight end on the left (`gaps(lane)`). It states two 2026 facts, both general: outside zone as the base run of Shanahan-style offenses, and Klay Kubiak calling the run game "the foundation" (ABC7, December 2026).
- Session 6, `nfl-06-play-action` (ids `nfl6-<slug>`), is the second of that phase. Its figures are the `PASS_PLAYS` (the run look and the play action beside it, the second level stepping up, the boot, naked and guarded boots, a boot off outside zone), and its question picture is a naked boot from the pistol. Its 2026 case is how often the 49ers use play action (22.5%, 18th of 32) and motion (about 60%, the most in the league), by one tracker through Week 15, with the words "trackers disagree" and a labelled reading.
- Session 7, `nfl-07-route-concepts` (ids `nfl7-<slug>`), opens the phase "How does a pass play work?". Its figures are `routeChart` and the six `concept`s (smash, flood, mesh, drive, dagger and Yankee, each with its target ringed; two of them against a zone, shaded, as a "Suppose"); its question pictures are smash and mesh run from trips (`smash trips`, `mesh trips`), with no ring and no name in the corner, since either would give the answer away. It claims no real 2026 play: Yankee is drawn as a Shanahan-style shot, in general words. A table gives each concept and the defender it targets.
- Session 8, `nfl-08-protection` (ids `nfl8-<slug>`), is the last of the phase "How does a pass play work?". Its figures are the `PROTECTIONS` (the count, the Mike call, max protect, a hot route against a sixth rusher, a chip, a left tackle alone, and the same count with no hot route for a sack drawn as a case); its question picture is the same count from the pistol, turned around. The one 2026 fact is that Trent Williams is the 49ers' left tackle; the deck claims nothing about how often he is alone. The Mike call is taught here, and later sessions refer to it in a clause.
- Sessions 9 to 11 come after the pass phase in the topic, in two phases: "What is the defense doing?" (`nfl-09-fronts`, fronts and pressure; `nfl-10-coverage`, coverage) and "How does the quarterback read it?" (`nfl-11-qb-before-the-snap`, the quarterback before the snap).
- `content/src/nfl/defense-plays.ts` draws the defense, on top of `diagrams.ts` (`scene` and `renderScene`) and its exported constants. `frontDiagram` draws the offensive line close up with the 11 defenders across it, each down lineman carrying his technique number (0, 1, 3, 5 or 9), the linebackers and the backs; a front that is not 11 is refused, and the `aria-label` says odd or even from the count of down linemen. `techniqueLadder` draws the numbers along the line with a wide 9 and the gaps A to D under it. `defenseDiagram` puts an offense (a personnel code or players) and a defense across the line, with the named defenses `ALIGNMENTS` (`light`, `base`, `heavy`), the box outlined and counted from the positions of the defenders and titled "6 in the box", numbered callouts for the order of a read, and paths from a named player: a red rush, a blue move (a drop or a rotation), a black route, and a dotted man line from a defender to the receiver he covers. A path must start at a player on the side its kind names, and the title counts how many rush from the paths. `coverageShell` and `coverageDiagram` draw Cover 0, 1, 2, 3, 4 and 6 as a nickel defense settles, with the deep zones shaded so that they never overlap, and `leveragePanels` draws a defender inside, head up or outside a receiver. The heads of the paths are the same small triangles as in `diagrams.ts`, from `svg.ts`, because a deck has no `<marker>`. `content/test/nfl-defense-plays.test.ts` tests it: 11 defenders with 4, 5 or 6 backs, in the view box and apart, in every front, alignment and coverage; every path starts at its player; deep zones do not overlap, and each deep defender stands in one; one deep safety for Cover 1 and 3 and two for 2, 4 and 6.
- `content/src/nfl/qb-reads.ts` draws what the quarterback does after the snap, for sessions 12 and 13, on top of `diagrams.ts` (it uses the exported `drawPlayer` and the constants). `dropStrip(names)` draws one to four drops side by side, each from behind the center and two guards: the quarterback, then a numbered footprint for every step back, the last one in amber and marked "ball out". A drop is `3-step`, `5-step` or `7-step` from under center, or `shotgun`, where he starts well back and takes two; `drop(name)` gives the footprints as data. `content/test/nfl-qb-reads.test.ts` tests it: the steps are numbered from 1 with no gap, the quarterback starts at the depth the formations draw him, a longer drop ends deeper and the shotgun takes fewer steps than the shortest drop under center, no footprint touches another or the quarterback or the center, one footprint per panel is marked, and everything is inside the view box.
- Two things a drawing of `diagrams.ts` can do to show only what a play is about. `omit` takes one player as well as a role or a label: `"LB@250"` leaves out the linebacker who stands at x 250. And the top of a picture comes up to the highest point of an arrow, so a route that goes above the defense is not cut off; a picture whose arrows stay below the defense is as tall as before.
- `readOption(name)` in `qb-reads.ts` draws the read option of session 13 on a shotgun backfield, with only the line, the two backs and the four linemen: the line blocks as on outside zone, in three doubles, and the end on the left is ringed, named in the picture and not blocked. The quarterback's keep and the back's give are paths that go through one point, `MESH`, which is marked with a dot; they are bent so that each passes exactly through it, then split, the keep around the end and the give behind the blocks. `READS.read` shows both paths; `READS.crash` has the end crash inside, so the quarterback keeps and the give is a dotted fake; `READS.wide` has him stay wide, so the back takes it and the keep is the fake. `content/test/nfl-qb-reads.test.ts` tests it: give and keep both pass through the mesh and split there, toward the end and away from him, the one ringed end is a lineman whom no block ends at while the other three are blocked, and one of the two paths is dotted in `crash` and `wide`, neither in `read`.
- `rpo(name)` in `qb-reads.ts` draws the run-pass option of session 13 on the same shotgun backfield: the five linemen each block one defender, the back runs to the right, and a slot receiver runs up the left and then in, behind the one defender no one blocks, who is ringed. `RPOS.linebacker` reads a linebacker on the left (the second linebacker on the right is left out), `RPOS.nickel` the nickel back over the slot. `checkRpo` refuses a drawing that does not read exactly one defender, that blocks the one it reads, or that puts two blockers on one defender. `content/test/nfl-qb-reads.test.ts` tests it: the read defender is a linebacker or the nickel back whom no block ends at, every blocked defender has one blocker and all five linemen block, the back's path is "run", the receiver's is "throw" and ends farther from the line than the read defender and clear of him, and the three refusals.
- Session 12, `nfl-12-qb-after-the-snap` (ids `nfl12-<slug>`), is the second of the phase "How does the quarterback read it?". Its figures are a numbered progression (the reads 1, 2 and 3 and the check-down C, drawn with `Arrow.label`), the `dropStrip`, a Cover 1 look where the quarterback's eyes pull the deep safety one way and the ball goes the other, and two field strips for its cases; its question picture is a new set of numbered reads, from under center with trips. It teaches the throwaway and intentional grounding with the rule as the league states it (inside the tackle box, under pressure, a throw with no eligible receiver nearby; outside the box, a throw that reaches the line is legal). Its 2026 cases come from ESPN's play-by-play and ABC7: a short pass to Christian McCaffrey that went 50 yards on 17 December (the read is not on record, so it is not called a check-down), and the interception at Atlanta on 25 October that ABC7 called a throwaway gone wrong.
- Session 13, `nfl-13-option-and-rpo` (ids `nfl13-<slug>`), is the third of the phase "How does the quarterback read it?". Its figures are `readOption("read")` (the mesh, then a give or a keep), `rpo("linebacker")`, and, for its cases, `readOption("crash")` and `readOption("wide")` stacked, and `rpo("nickel")`; its questions are in words only, so none reuses or mirrors a figure. It states the one-yard rule as the league does (a lineman may be no more than one yard past the line when the quarterback throws a pass that crosses it; a throw behind the line is exempt) and says that offenses built on play action from under center tend to run fewer RPOs as a tendency, never about the 49ers. It claims no 2026 rate for the option or the RPO, which are not on record; the one named team is Baltimore in 2019, as history with no number.
- Session 14, `nfl-14-play-calling` (ids `nfl14-<slug>`), opens the last phase, "Why that call?", of the topic. Its figures are two drawings of the same look before the snap (the I, the tight end, X and Z, and a base defense): early, outside zone to the right, with every lineman blocking that way and the back's path wide to the right labelled "run"; later, the back's fake of the same path in dots, the three linebackers stepping up into the gaps in blue with the middle one ringed, the tight end blocking, a post on the right and a cross on the left that ends behind the linebackers. It is drawn as a "Suppose", and its questions are in words only. It says that Kyle Shanahan calls the 49ers' plays by ESPN's list of play-callers and that Klay Kubiak is the offensive coordinator, and it names the situations of the call sheet without teaching them: session 15 does. The screen and the draw get one sentence each and no question. Its one count is a range over three 2026 games, by our count of ESPN's play-by-play and ESPN's shotgun tag: not in shotgun, about two thirds to three quarters of the snaps were runs; in shotgun, about three quarters to nine tenths were passes. No single play is named.
- An arrow of `diagrams.ts` can be a defender's step or drop: `move: true` on an `ArrowSpec` draws it blue and solid, with the head and the start gap of any arrow, and the `aria-label` says "Blue arrows are defenders who step up or drop." Blue and dashed is still motion before the snap. A drawing with no such arrow comes out as before.
- `content/src/nfl/drive-charts.ts` draws the drive pictures of sessions 15 and 16, on the shared pieces of `svg.ts`. `driveRows` turns a drive (a start, then snaps and flags, in yards from the offense's own goal line) into rows that each start where the one before ended: a snap has a down, the yards to go (or "goal"), a run or a pass, the yards gained and a few words; a flag is a penalty that moves the ball without a snap and without a number. A drive that leaves the field, ends a touchdown short of the goal line, or kicks a field goal from the goal line is refused. `driveChart` draws one row for each snap on a strip of the field to scale (so a snap of no yards still shows, as a dot): a number and the down, an arrow that runs right for a gain and left for a loss, dotted links from the end of one row to the start of the next, the red zone shaded when the strip reaches it, and "TD" or a kick and "FG" at the end. `scorePanel` draws the quarter, the clock, each score and, if given for both teams, the timeouts each has left. `roomStrips` draws, to scale from the 50 to the end line, the same safety (about 12 yards deep, a sketch) with the room behind him in each strip, to show how little there is near the goal line. Every drawing writes its `aria-label` from the same data, keeps its marks inside the view box, and has no `id` or `<marker>`. `content/test/nfl-drive-charts.test.ts` tests it: the arrows chain (a flag moves the next start, and is not numbered), gains run right and losses left, the numbers are 1 to n, and what cannot be drawn is refused.
- Session 15, `nfl-15-situations` (ids `nfl15-<slug>`), is the second of the last phase, "Why that call?". Principle: when the clock or the field gets short, the maths changes. Its rules are what stops the clock (a spike costs a down; out of bounds keeps the clock stopped until the snap in the last two minutes of the first half and the last five minutes of the game, and otherwise it restarts when the ball is set), the two-minute offense (two outs drawn with `fieldDiagram`), the four-minute offense, the red zone (`roomStrips`), the red zone throws (quick throw, fade, back-shoulder, rub) and fourth down with the score maths (one score adds at most 8). Its cases are 29 Nov (fourth and goal at the 3, a table of what each choice leaves Seattle needing, with no verdict), 17 Dec (the last snaps of a drive that stalled at the goal line, as a `driveChart` with a flag and a kick; the 81% red zone rate, ABC7, 5 Dec; the Chargers' two-point try, 31-13 to 31-15) and "Watch for". Its question picture is a `scorePanel` of a made-up score.
- Session 16, `nfl-16-a-drive` (ids `nfl16-<slug>`), is the last session. Principle: put it together, the same looks in the same order on every snap. Its rules are a seven-step checklist, down and distance (the success test and the next down), the look and ESPN's shotgun tag (with the tendency by our count of ESPN's play-by-play in three games, as ranges), where to look on TV (the safeties, the line, the ball; the All-22 film), how to read a play-by-play line, and brackets and scrambles. The case is one drive, the 49ers' first of the third quarter on 17 Dec (7 snaps, 71 yards, 3:27, 21-7 to 28-7), snap by snap and drawn twice as a `driveChart`; the deck states only what the play-by-play shows and calls the rest "what to look for". The five questions use another drive (29 Nov, fourth quarter, Mac Jones, five snaps from the Seattle 23 to a touchdown), one question for each snap, each with a `yardStrip` of its own snap and no teaching figure.

## The financial analysts course

The topic `financial-analysts` is a course of narrated decks on what financial analysts do: their day, what they are responsible for, the tools they use, and what success looks like. It is the first **desktop** topic: 10 sessions of about 20 minutes, in the 16:9 look. It follows one quarter of Harbour Roast, a made-up café chain, from two desks: Sam, in planning and analysis inside the company, and Alex, in equity research at a broker.

Every session has the shape of a course, as "The Agent SDK course" describes it: principle, rules, cases, then five questions that each name their slide. `financial-analysts.test.ts` runs `describeCourse` on it, with the desktop as its screen. The test also checks that the tables of a session are numbered in order, and names the lab as an extra after session 9. Session 5 was written first, to try the desktop look. The topic lists the sessions that are written, and the lab.

| #   | Id                                           | Subject                            |
| --- | -------------------------------------------- | ---------------------------------- |
| 1   | `financial-analysts-01-several-jobs`         | One title, several jobs            |
| 2   | `financial-analysts-02-inside-month`         | Inside: a month with Sam           |
| 3   | `financial-analysts-03-outside-quarter`      | Outside: a quarter with Alex       |
| 4   | `financial-analysts-04-reading-accounts`     | Reading the accounts               |
| 5   | `financial-analysts-05-explaining`           | Explaining what happened           |
| 6   | `financial-analysts-06-what-comes-next`      | Saying what comes next             |
| 7   | `financial-analysts-07-worth-the-money`      | Inside: is it worth the money?     |
| 8   | `financial-analysts-08-share-worth`          | Outside: what is the share worth?  |
| 9   | `financial-analysts-09-toolkit`              | The toolkit, and how it goes wrong |
| 10  | `financial-analysts-10-what-good-looks-like` | What good looks like               |
| Lab | `financial-analysts-lab`                     | Lab: work the Harbour Roast model  |

Where things live:

- `content/src/financial-analysts-<nn>-<name>.ts` is the source of a session; `content/src/financial-analysts/parts.ts` lists the written sessions in order, and `common.ts` holds the track name.
- `content/src/financial-analysts/sources.md` is the source list: every real number, quote and rule on a slide, with the page it was read on. The rest is common practice, or the course's own made-up examples. A second agent checks every session before it is published.
- `content/src/financial-analysts/harbour-roast.ts` is the model of the company: its drivers (cafés, orders per café per day, the average order, the ingredients) for the plan, the quarter that happened and the year before, and the sums that turn them into sales, profit and the causes of a change. `usd` and `usdSay` write one amount for the slide and for the voice. Every figure on a slide comes from this file, and `harbour-roast.test.ts` recalculates it, so a slide cannot drift from the model.
- `content/src/financial-analysts/statements.ts` adds what the company owns, owes and pays: the lines of the profit statement, the balance sheets of June and September, the cash flow that joins them, a year of one new café, and the interest cover after a loan. `statements.test.ts` checks that the balance sheet balances and that each statement joins the next. `the-quarter.ts` and `the-accounts.ts` hold the amounts of both models that the slides show.
- `content/src/financial-analysts/forecast.ts` holds the forecasts of session 6: the next quarter in three cases, what each driver moves when it is 1% worse, the orders a profit would need, and the size and bias of two regions' forecast errors. `forecast.test.ts` checks them against the model.
- `content/src/financial-analysts/valuation.ts` holds money over time: the value today of a later amount and of equal yearly amounts, net present value, and payback. It refuses rates of −100% or less and years that are not whole. `the-case.ts` uses it for Sam's case in session 7: one new café over its ten years, after tax at 10%, at the orders of each kind of site, the orders at which it is worth nothing, and the first step of the loan. `valuation.test.ts` checks both.
- `content/src/financial-analysts/the-share.ts` holds Alex's view of the share in session 8: next year's profit a share, the price and its P/E, three made-up peers, the value if profit never grew, and what the 30 cafés of Sam's case add to each share. `price` and `dollarsSay` write a share price for the slide and for the voice. `the-share.test.ts` checks it.
- `content/src/financial-analysts/the-toolkit.ts` holds the sums of session 9: a change measured on the average of two numbers and the slip that divides by their sum, as in JPMorgan's spreadsheet in 2012; a forecast total that misses the four newest cafés and the check that finds the gap; and the hours of one monthly report done by copy and paste or by a query. `the-toolkit.test.ts` checks them.
- `content/src/financial-analysts/the-year.ts` holds the figures of session 10: two analysts' years, scored on the size and bias of their forecasts and on the decisions they were asked into, and the stop rule of Sam's case with the orders of the first 15 cafés six months on. It refuses counts that cannot be true. `the-year.test.ts` checks it.
- The lab, `financial-analysts-lab`, is an html item: six steps, each asking a question before its sliders open (predict first, then try). `build-item` builds decks and listens only, so the lab is written by `npx tsx content/src/financial-analysts/write-lab.ts`, which writes the folder into a temporary one, runs `checkItem` on it, and swaps it in. `financial-analysts-lab.ts` holds the words and questions. `lab-tables.ts` holds the sums, from the model, for every slider position: the order of session 5's switches, the blend of cafés near and far from the rival (session 6's base at 31 cafés, its downside at about 72), the planted mistake, and session 7's café. `lab-data.ts` turns them into what the page shows, so the page does no sums or formatting. `lab-page.ts` writes the manifest and the page (Preprint, `lab-style.ts`, the numbers as JSON, the bridge, `lab-script.ts`). The script opens the step that the app asks for; the steps before it are review and send nothing; each question takes one answer per visit; nothing waits on a slider, so the checker can finish it; the last Next calls `study.done()` once. `lab-tables.test.ts` and `lab-data.test.ts` check the numbers against the model; `lab-page.test.ts` and `lab-flow.test.ts` drive the page in Chromium as the app holds it (`lab-host.ts`), at desk and phone sizes, day and night, and fail if the folder is older than its source; `e2e/financial-analysts-lab.spec.ts` runs it in the app, through the done screen's Look again and a resume at step 4. A change raises the lab's version and keeps its question ids in order.
- `content/src/financial-analysts/charts.ts` draws the charts. `causeBars` shows the causes of a change as bars from zero, losses to the left and gains to the right, with their sum under a line. `levelBars` shows levels from zero, beside a dashed line such as the plan if there is one. `calendar` shows days or weeks in rows, each with its work, tinted by the kind of work. `chain` shows boxes from top to bottom, joined by arrows that say what passes. All of them write their `aria-label` from the same data and refuse data that cannot be drawn, such as words wider than their cell. `analyst-charts.test.ts` tests them: every bar starts at zero and is to scale.

## The buy-side desk course

The topic `buy-side-desk` (`content/topics/buy-side-desk.json`, a phone topic) is a course of narrated decks on the daily loop of a buy-side desk, written from a private study guide. It is planned as 15 sessions and a closing quiz; `parts.ts` lists the sessions written so far. Session 7, `buy-side-desk-07-execution` (what getting in costs, as the client of an algorithm marks it), was written first. A session has the shape of a course, as "The Agent SDK course" describes it.

- `content/src/buy-side-desk-<nn>-<name>.ts` is the source of a session; `content/src/buy-side-desk/parts.ts` lists the written sessions in order, and `common.ts` holds the track.
- `content/src/buy-side-desk/book.ts` computes every worked number, one part for each session under a `// Session N` comment. Session 7, for example, has the implementation shortfall of a buy order and its four parts, the square-root impact rule, the share of volume where impact reaches an edge, and slippage against a benchmark; session 1 has what an investor keeps after fees (`investorKeeps`) and alpha after beta (`alphaPercent`). A value that cannot be is a `RangeError` that names it. `content/test/buy-side-book.test.ts` tests it.
- `content/src/buy-side-desk/figures.ts` holds the drawings of the course, 340 units wide for a phone, one part for each session that has one. Session 7 has `impactCurve`, the square-root rule with labelled points, and `paperGainSteps`, from the paper gain down to the real one, both drawn from the numbers of the book; session 2 has `loopDrawing`, the steps of the daily loop (`LOOP`) with their owners; session 4 has `breakEvenLine`, the hit rate a strategy needs at each ratio of average win to average loss. `content/test/buy-side-figures.test.ts` tests them.
- `content/src/buy-side-desk/sources.md` is the fact ledger: a section for each session, one row for each fact, with its source and the hedge the deck must keep. `content/test/ledger.ts`, which every course made from a study guide shares, checks each deck against it (every number shown has a row, every quoted hedge is said), and `content/test/buy-side-desk.test.ts` runs that, the course shape and `guide-rules.ts`, which refuses words that speak to the guide's reader about their own work.

## The workflow agents course

The topic `workflow-agents` (`content/topics/workflow-agents.json`, a phone topic) is a course of narrated decks on agents that run a company's daily work, written from a private study guide. It is planned as 18 sessions around one made-up case, a refund desk for an online shop; `parts.ts` lists the sessions written so far. Session 11, `workflow-agents-11-the-code` (the code that takes decisions away from the model), was written first. A session has the shape of a course, as "The Agent SDK course" above describes it.

- `content/src/workflow-agents-<nn>-<name>.ts` is the source of a session; `content/src/workflow-agents/parts.ts` lists the written sessions in order, and `common.ts` holds the track.
- `content/src/workflow-agents/refund_desk_phone.py` is the example program of the course. The regions that slides quote are marked with `# snippet:<name>` comments and wrapped to fit a phone. `content/test/refund-desk.test.ts` runs it with `python3`, with the agent SDK replaced by a stub (`content/test/refund_desk_harness.py`) and a database of its own, and holds what the slides say it does: the three modes, the refusals, the gate, the options and the worker. A machine with no `python3` fails that test.
- A slide shows code only as a region of that file, at most 12 lines of 36 columns and 6 blocks a deck; a name of at most 20 characters may stand in a sentence ("The snippet rule" above).
- `content/src/workflow-agents/figures.ts` holds the drawings that are not tied to one deck, as SVG text for a phone, one part for each session under a `// Session N` comment. Session 1's `FOUR_PEOPLE`, for example, is the one case as its customer, agent, approver and supervisor see it, and session 2's `ONE_AGENT_STEP` is a workflow with one agent step inside. `content/test/workflow-agents-figures.test.ts` tests them. A drawing that one deck alone shows stays in that deck's source.
- `content/src/workflow-agents/sources.md` is the fact ledger: a section for each session, one row for each fact, with its source and the hedge the deck must keep. `content/test/ledger.ts`, which every course made from a study guide shares, checks each deck against it (every number shown has a row, every quoted hedge is said). `content/test/workflow-agents.test.ts` runs that, the course shape, the snippet rule and `guide-rules.ts`, which refuses words that speak to the reader about their own work.
