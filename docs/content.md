# Content

This page is about the folder `content/`: what is in it, how it is tested, and what a machine needs to build and test it. The format of an item is in [content-format.md](content-format.md), and the code that builds one is in [kits.md](kits.md).

## Prerequisites

- **JDK 21 or newer.** The content tests compile and run the Java that the decks show. `javac` is found in `JAVA_HOME/bin` first, then on the `PATH`. A machine with no JDK, or a JDK older than 21, **fails** the content tests with a message that names JDK 21. They never skip.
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

- `findJdk()` finds `javac` and needs major version 21 or newer.
- `compileTree(folder)` compiles every `.java` file under a folder with `javac --release 21 -Xlint:all -Werror` into a temp folder. A warning is an error, so a deprecated call fails. A failure throws the compiler's own message, which names the file and the line.
- `runMain(classes, className, { timeoutMs })` runs a class. An exit code other than 0 is reported with the output, and a class that does not end within the timeout is killed and reported.

`content/test/javac.test.ts` tests the harness on fixtures in a temp folder.
