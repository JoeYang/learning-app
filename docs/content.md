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

- `checkClasses(root, files)` names the class of every file `Check.java` by its path under the root: `lowlatency/pool/Check.java` is `lowlatency.pool.Check`. A `Check.java` outside the root, or in no package, is an error.

`content/test/javac.test.ts` tests the harness on fixtures in a temp folder.

`content/test/java-tree.test.ts` tests the Java by itself: it compiles the whole of `content/src/java`, and runs every class named `Check` that `checkClasses` finds. So a package is tested from the commit that adds it, with no list to keep, and a tree with no `Check` fails. `content/src/course/java.ts` holds `JAVA_ROOT` and `javaSnippet` for every course.

## The Java track: five sessions

The track "Java for low-latency trading" has five narrated decks, each about ten minutes with five self-marking questions. The app asks no warm-up questions: a session is the deck, then its check.

| #   | Id                           | Subject                                   |
| --- | ---------------------------- | ----------------------------------------- |
| 1   | `agent-sdk-01-when-to-build` | When to build an agent, and how to choose |
| 2   | `agent-sdk-02-the-loop`      | The loop, and checking its work           |
| 3   | `agent-sdk-03-tools`         | Tools: the agent-computer interface       |
| 4   | `agent-sdk-04-mcp`           | Custom tools and MCP                      |
| 5   | `agent-sdk-05-permissions`   | Permissions: who may do what              |
| 6   | `agent-sdk-06-hooks`         | Hooks: guarantees around a model          |
| 7   | `agent-sdk-07-context`       | Context engineering                       |
| 8   | `agent-sdk-08-subagents`     | Subagents and orchestration               |
| 9   | `agent-sdk-09-sessions`      | Sessions, state and output                |
| 10  | `agent-sdk-10-production`    | Running an agent for real                 |

Where things live:

- `content/src/java-ll-<n>-<name>.ts` is the source of a deck. `content/src/java-ll/common.ts` holds the track name, the engine (`edge-tts`) and the voice (`en-GB-RyanNeural`), and passes on `javaSnippet` from `content/src/course/java.ts`.
- `content/src/sessions.ts` lists the sessions in order, each with its check class.

The snippet rule: code on a slide comes only from a `// snippet:name` region of the Java, read with `snippet()` (see [kits.md](kits.md)). There is no `<code>` outside a block, and no Java punctuation in the words of a slide or a question. So a slide cannot show code that does not compile. `content/test/snippet-rule.ts` holds the rule: `snippetProblems(deck, regions, limits)` lists what breaks it, and `describeSnippets(decks, limits)` tests some decks against the regions of `content/src/java`. A course gives its own limits: the most lines of a block, the most columns of a line, and the most blocks in a deck. The five example decks allow 16 lines of 60 columns. `snippet-rule.test.ts` tests the rule on made-up decks, each way of breaking it included.

The tests, all in `content/test` and run by `npm test`:

- `sessions.test.ts` validates each deck, checks its engine and voice and the question rules, builds it silently and runs `checkItem`, and runs `describeSnippets` on the five decks. The Java itself is tested by `java-tree.test.ts`.
- `built.test.ts` checks the five ids, and for each built folder that exists: the manifest matches the source (so a stale build fails), 4 or more questions with key and why, 8 to 12 minutes, the page under `ITEM_MAX_BYTES`, and the narration by `edge-tts` with `en-GB-RyanNeural`. A folder that is not built is skipped by name.

To build a deck, with `uv` installed and the network available (the text of the slides goes to Microsoft's speech service):

```text
npm run build-item -- content/src/java-ll-1-object-pool.ts
npm run check-item content/java-ll-1-object-pool
```

`--voice` is not needed: the source names the voice. To hear the other voice, set `voice: "en-GB-ThomasNeural"` in `content/src/java-ll/common.ts` and build to another `--out` folder.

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

`content/test/course-shape.ts` holds the checks of a course as `describeCourse`, so that every course is held to the same shape, and `agent-sdk.test.ts` runs them for this one. For each part: the deck validates; its id, track and voice; it opens with its title and asks nothing before it teaches; its teaching slides go principle, rules, cases, with each step present; it ends with exactly five questions, each with `teaches`; the topic lists the parts in order. For a built folder: it matches its source, every question has its `slide`, and it is at most 10 minutes.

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

The topic `java-low-latency` (`content/topics/java-low-latency.json`, a phone topic) is a course of narrated decks on building a low-latency trading path in Java: where the time goes, keeping the collector out of the way, sharing work between threads without waiting, keeping the JVM predictable, proving the whole path, and what everyday tools such as a hash map cost on it. It is written for Java 25. All 16 sessions are written. Sessions 1 to 13 follow the path; from 14 on, each takes one everyday tool and what it costs there.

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

Where things live:

- `content/src/java-low-latency-<nn>-<name>.ts` is the source of a session; `content/src/java-low-latency/parts.ts` lists the written sessions in order, and `common.ts` holds the track name.
- `content/src/java/lowlatency/<package>/` is the Java of one session: the classes whose `// snippet:` regions its slides show, and a `Check` that runs every behaviour the slides state about the code. It uses the JDK alone, with no library.
- `content/src/java-low-latency/sources-<nn>-<mm>.md` are the fact ledgers. A statement on a slide is one of three kinds: a sourced fact (what a Java release does, a JEP, a library's design, a measured number), with its quote and its source; common practice, which carries no specific number, version or name; or the course's own story and view, which the slide marks ("Suppose", "Our guidance"). Before a session is shown, a second agent checks it against the ledger, the sources and the running Java.
