import {
  code,
  env,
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
  javaSnippet,
  principle,
  rule,
} from "./java-low-latency/common";

/**
 * Session 19 of the Java for low-latency trading course: text at the edge, numbers inside.
 * Principle: turn text into a number once, where it arrives. Rules: a String is two objects, the
 * calls that copy, eight letters in a long, numbering the symbols before the open, an order id
 * that is a number, and a view that is not a String. Cases: two option names that pack to one key,
 * and one order line read in two ways. It charges the budget row "Decode the tick". Session 4 said
 * to keep strings off the hot path; this one says what to do with the text that arrives. Every
 * fact is in `java-low-latency/sources-17-19.md`; the Java, a model, is in
 * `java/lowlatency/symbols`.
 */

const SYMBOLS = "lowlatency/symbols/Symbols.java";

const SRC_RUN = `<span class="small">Measured on Java 25</span>`;
const SRC_DOC = `<span class="small">Java 25 documentation</span>`;
const SRC_JDK = `<span class="small">JDK source code</span>`;
const SRC_ITCH = `<span class="small">Nasdaq TotalView-ITCH 5.0</span>`;
const SRC_AGRONA = `<span class="small">Agrona, source code</span>`;
const SRC_FIX = `<span class="small">FIX 4.4, field 11</span>`;

/** The titles of the slides that the questions name in `teaches`. */
const T = {
  two: "A String is two objects",
  copy: "Calls that copy",
  pack: "Eight letters fit in a long",
  number: "Number them before the open",
  id: "Make your own id a number",
  view: "A view is not a String",
  strikes: "Two strikes, one key",
  line: "One line, read two ways",
} as const;

const deck: DeckSource = {
  id: "java-low-latency-19-symbols-and-ids",
  version: 1,
  title: "Symbols and ids",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 19. Symbols, prices and order ids arrive as text. Turn each into a number once, at the edge, and no String is made. Packing, numbering, parsing in place, and the traps in each. Facts are from the sources named.",
      "Welcome to session nineteen, on symbols and ids. Session four said to keep strings off the hot path. But symbols, prices and order ids arrive as text, so what do you do with them? This session shows how to turn each one into a number, once, at the edge, without making a String. We cover what a String costs, how to pack a symbol, how to number the instruments before the open, and the traps on the way. Two cases follow, then five questions.",
    ),

    principle(
      "Every message brings text",
      `<p>In a FIX message the symbol, the price, the quantity and the order id all arrive as letters and digits.</p>` +
        `<p>The easy way makes a String of each piece. We cut up and parsed one line of six fields that way: 1,144 bytes. ${SRC_RUN}</p>` +
        env(
          "example",
          "Suppose 100,000 lines a second. That is 114 MB of garbage a second, to read four numbers and a name.",
          { number: 1 },
        ),
      "Messages bring text. In a FIX message, the symbol, the price, the quantity and the order id all arrive as letters and digits. The easy way is to make a String of the line, split it at the separators, cut off the field numbers, and parse the pieces. We did that to one short line of six fields, and it allocated one thousand one hundred and forty four bytes. Suppose a hundred thousand lines a second. That is a hundred and fourteen megabytes of garbage every second. And none of it was needed, because the bytes were already there.",
    ),
    principle(
      "Text stays at the edge",
      `<p>${hl("Turn text into a number once, where it arrives. Inside, use only the number.")}</p>` +
        `<p>Text is needed again only when a message leaves. Then copy bytes that were prepared before the open.</p>` +
        `<p>This session charges the row Decode the tick: 1 µs. The budget is made up.</p>`,
      "So here is the principle. Turn text into a number once, at the place where it arrives. Everything inside uses only the number: the book, the position, the risk limits. Text is needed again only when a message leaves, and then you copy bytes that you prepared before the open. The text itself never travels through the engine. This session charges the row called decode the tick, one microsecond, the same row as session five, and the budget is made up.",
    ),

    rule(
      T.two,
      `<p>A small object, and an array that holds the letters.</p>` +
        table(
          1,
          "Bytes for one new String.",
          ["Letters", "Bytes"],
          [
            ["3 or 6", "48"],
            ["13", "56"],
            ["20", "64"],
          ],
        ) +
        `<p>${SRC_RUN}. Compact headers, the default from Java 27 (JEP 534), save up to 8 bytes.</p>` +
        `<p>A String keeps its hash code after the first use. ${SRC_JDK} One made from a message is new, so it is hashed again.</p>`,
      "Rule one: a String is two objects. One is small, and holds a pointer, a hash code and two flags. The other is an array with the letters. So even a symbol of three letters takes forty eight bytes. With compact headers, the default from Java 27, a String takes up to eight bytes less. In C plus plus, a short string usually sits inside its object. In Java it never does. You may have heard that a String remembers its hash code. That is true, but the memory belongs to that one object. A String made from a message is new, so its letters are hashed again for every message. The saved hash code only helps a String that you keep.",
    ),
    rule(
      T.copy,
      table(
        2,
        "Bytes for one call.",
        ["Call", "Bytes"],
        [
          ["Cut out six letters", "48"],
          ["Split a line into six", "408"],
          ["Format two values", "over 430"],
          ["Parse digits in place", "0"],
        ],
      ) +
        `<p>${SRC_RUN}</p>` +
        `<p>The parse methods for whole numbers also take a range of a text: “beginning at the specified beginIndex”. ${SRC_DOC} So there is no need to cut the piece out first.</p>`,
      "Rule two: know the calls that copy. Cutting a piece out of a String sounds free, but it copies the letters into a new String: forty eight bytes for six letters. Splitting a short line into its fields makes a String for each field, an array, and some more on the way: over four hundred bytes. A format call costs about the same. Parsing digits where they lie costs nothing. The standard methods that parse whole numbers also accept a range, with a begin index and an end index, so there is no need to cut the piece out first. Or read the digits straight from the bytes of the message, as our model does.",
    ),
    rule(
      T.pack,
      code(javaSnippet(SYMBOLS, "pack")) +
        `<p>Equal letters give an equal number, and no object is made.</p>`,
      "Rule three: eight letters fit in a long. A letter in a message is one byte, and a long has eight bytes. So shift the letters in, one by one, and the symbol becomes a number. Equal letters give an equal number, so the number can be the key of a map with primitive keys, from session sixteen. Making a String and asking a standard map took forty eight bytes and about twenty nanoseconds. Packing the letters and asking a primitive map took no bytes, and eight to fifteen nanoseconds. The length test at the top matters, and the first case shows why.",
    ),
    rule(
      T.number,
      `<p>Before the open, give each symbol of the day a small number, and fill the table from packed letters to number.</p>` +
        `<p>On the path, one lookup turns the text into it. Book, position and limits are arrays indexed by it (session 18).</p>` +
        `<p>Nasdaq's feed does this for you, with numbers that are “dynamically assigned each day”. ${SRC_ITCH} Never store them overnight.</p>` +
        `<p>Our guidance: reject an unknown symbol. Do not add it.</p>`,
      "Rule four: number them before the open. Give each of today's symbols a small number, and fill the table from packed letters to number. During the day, one lookup at the edge turns the text into that number. After it, the book, the position and the limits are plain arrays, as in session eighteen. Some feeds do this for you. Nasdaq assigns a number to each stock every day, and perhaps not the same one tomorrow, so never store it overnight. Our guidance for an order in an unknown symbol: reject it. If your venue lists new instruments during the day, keep spare slots, and add one only from the venue's own message, with its limits set first.",
    ),
    rule(
      T.id,
      `<p>Each order carries an id that its sender makes up: “as assigned by the buy-side”. ${SRC_FIX} It comes back on every fill.</p>` +
        `<p>So make yours digits from a counter. On the way back they parse to a long, the key of session 16's map.</p>` +
        `<p>It must be unique for at least the day. After a restart, start above the last one used.</p>` +
        `<p>If a client chose the text, keep its bytes in a slot made at start-up.</p>`,
      "Rule five: make your own id a number. Every order you send carries an id, and the sender makes it up. In FIX it is field eleven, and it comes back on every fill. So make it digits from a counter: they parse to a long, the key of the map from session sixteen. A cancel gets an id of its own, and FIX carries the id of the order in field forty one. The id must be unique within the trading day, and for longer if your orders rest for days. After a crash, you may not know the last one you used. Our guidance: keep the date and a count of restarts in the top digits, so that you never need to know.",
    ),
    rule(
      T.view,
      `<p>Libraries offer a view: one object that reads the bytes of a message as text, and copies nothing. Agrona has one.</p>` +
        `<p>But that view equals only itself: it defines no equals and no hash code. ${SRC_AGRONA} A map keyed by String does not find it, even with the same letters.</p>` +
        `<p>Comparing two such types is “in general, undefined”. ${SRC_DOC}</p>` +
        `<p>Use the method that compares content, or pack the letters.</p>`,
      "Rule six: a view is not a String. Libraries such as Agrona offer a view: one object that reads the bytes of a message as if they were text, and copies nothing. It is useful, and it has a trap. Agrona's view defines no equals and no hash code of its own, so it is equal only to itself. Look it up in a map with String keys, and the map answers that there is no such symbol, even when the letters are the same. Nothing fails. The documentation says that comparing two of these types is, in general, undefined. To compare one field with a constant, use the method that compares content. To look one up, pack the letters.",
    ),

    example(
      T.strikes,
      env(
        "example",
        "Suppose two options are named ESZ6 C6900 and ESZ6 C6950: ten characters each.",
        { number: 2 },
      ) +
        `<p>Cut to eight, both are ESZ6 C69. They pack to one key, and an order for one strike goes out for the other.</p>` +
        `<p>So refuse a longer name, as our model does. Use two longs, or the exchange's own number.</p>` +
        `<p>Spaces are a trap too. Nasdaq's symbols are “padded on the right with spaces”. Trim them first. ${SRC_ITCH}</p>`,
      "First case: two strikes, one key. Suppose two options are named E S Z 6, C 6900, and E S Z 6, C 6950. Each name has ten characters, and a long holds eight. If the code quietly packs the first eight, both names become the same key, and an order for one strike goes out for the other. Nothing fails. So refuse a longer name, as our model does, and use two longs, or the exchange's own number. Spaces are a second trap. Nasdaq's feed pads a short symbol with spaces on the right, so the same stock packs to one key with the spaces and another without. Trim them first, both when you fill the table and when you look one up.",
    ),
    example(
      T.line,
      table(
        3,
        "One order line of six fields.",
        ["Cost", "As text", "In place"],
        [
          ["Bytes", "1,144", "0"],
          ["Time", "220 to 280 ns", "about 50 ns"],
        ],
      ) +
        `<p>${SRC_RUN}, on our model</p>` +
        `<p>Both give the same answer: the symbol's number, the price as a count of ten-thousandths, the quantity and our id.</p>` +
        `<p>In place, a bad digit gives an error code, not an exception.</p>`,
      "Second case: one line, read two ways. The first way makes a String, splits it, cuts the pieces and parses them. The second walks over the bytes once, and reads each field where it lies. Both give the number of the symbol, the price, the quantity and our own order id. Our model counts a price in ten thousandths. Use the scale of your venue, and turn it into ticks before it reaches the book. The first way allocated over a kilobyte. The second allocated nothing, and took about a fifth of the time. And a bad digit gives an error code, not an exception, so a burst of broken messages costs no more than good ones.",
    ),

    questionSlide({
      id: "jl19-hashed-again",
      heading: "Hashed again",
      stem: "A String remembers its hash code. Yet a profile shows symbols being hashed on every message. Why?",
      options: [
        "The map clears the hash codes",
        "Each message makes a new String",
        "The symbols have too few letters to store",
        "The table is nearly full",
      ],
      answer: 1,
      why: "The saved hash code belongs to one String object. A String made from a message is a new object, so nothing is saved yet. Pack the letters, and make no String.",
      say: "A String remembers its hash code. Yet a profile shows symbols being hashed on every message. Why? Tap the answer you think is right.",
      teaches: heading("Rules", T.two),
    }),
    questionSlide({
      id: "jl19-the-wrong-strike",
      heading: "The wrong strike",
      stem: "Orders for one option sometimes go out for another. Their ten-character names are packed into one long. The likeliest cause?",
      options: [
        "The names are padded with spaces",
        "Two threads are sharing the table",
        "Only eight of them were packed",
        "The table has too few slots",
      ],
      answer: 2,
      why: "A long holds eight characters. Names that differ only in the ninth or tenth then get the same key. Refuse a longer name, or use two longs.",
      say: "Orders for one option sometimes go out for another. Their ten character names are packed into one long. What is the likeliest cause? Tap the answer you think is right.",
      teaches: heading("Cases", T.strikes),
    }),
    questionSlide({
      id: "jl19-never-found",
      heading: "Never found",
      stem: "A view over the message shows the right letters, but a map keyed by String never finds it. What is the fix?",
      options: [
        "Give the map more slots",
        "Use the view itself as the stored key",
        "Make the view once for each message",
        "Pack the letters into a key",
      ],
      answer: 3,
      why: "The view has no equals or hash code of its letters, so the map cannot match it. Packed letters are a plain number, and equal letters give an equal number.",
      say: "A view over the message shows the right letters, but a map keyed by String never finds it. What is the fix? Tap the answer you think is right.",
      teaches: heading("Rules", T.view),
    }),
    questionSlide({
      id: "jl19-a-new-symbol",
      heading: "A new symbol at two o'clock",
      stem: "At 2 in the afternoon, an order arrives for a symbol that is not in the table. What should the hot path do?",
      options: [
        "Reject the order",
        "Add the symbol to the table",
        "Use number 0",
        "Keep its text until the close",
      ],
      answer: 0,
      why: "Every array was sized for the symbols of the day, and no limit is set for a new one. Number 0 would be another instrument's. Reject it, and say so.",
      say: "At two in the afternoon, an order arrives for a symbol that is not in the table. What should the hot path do? Tap the answer you think is right.",
      teaches: heading("Rules", T.number),
    }),
    questionSlide({
      id: "jl19-id-on-a-fill",
      heading: "The id on a fill",
      stem: "You choose how your order ids look. Each fill brings one back, and you must find the order. Which id is cheapest to look up?",
      options: [
        "Symbol and time",
        "Digits from a counter",
        "Twenty random letters and digits",
        "The trader's name and a number",
      ],
      answer: 1,
      why: "Digits parse to a long where they lie, and a long is the key of a primitive map. The others are text: they need a String, or a key of several longs.",
      say: "You choose how your order ids look. Each fill brings one back, and you must find the order. Which id is cheapest to look up? Tap the answer you think is right.",
      teaches: heading("Rules", T.id),
    }),
  ],
};

export default deck;
