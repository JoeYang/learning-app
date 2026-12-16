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
 * Session 23 of the Java for low-latency trading course: messages that are not all fixed fields.
 * Principle: follow the header, keep the order of the schema, write every byte. Rules: the header
 * first, one cursor for texts and lists, order checks in tests, new fields at the end, nothing left
 * from the last message, and FIX with its count and its sum. Cases: an upgrade that breaks a reader
 * with constants of its own, and an old value that shows through. It charges the budget rows
 * "Decode the tick" and "Encode the order". Session 5 read fixed fields where they lie, and session
 * 19 read FIX digits in place; this one is about what comes after the fixed part. Every fact is in
 * `java-low-latency/sources-23-25.md`; the Java, a model, is in `java/lowlatency/codec`.
 */

const READER = "lowlatency/codec/OrderReader.java";

const SRC_RUN = `<span class="small">Measured on Java 25, on our model</span>`;
const SRC_CHECK = `<span class="small">Run on our model</span>`;
const SRC_SBE = `<span class="small">SBE project, its wiki</span>`;
const SRC_FIX = `<span class="small">FIX 4.4, fields 9 and 10</span>`;

/** The titles of the slides that the questions name in `teaches`. */
const T = {
  header: "The header says how long",
  cursor: "One cursor for the rest",
  checks: "Order checks, in tests",
  grow: "New fields go at the end",
  every: "Write every field",
  fix: "FIX: a count and a sum",
  monday: "The upgrade on Monday",
  stale: "The last order shows through",
} as const;

const deck: DeckSource = {
  id: "java-low-latency-23-sbe-and-fix",
  version: 1,
  title: "Messages that grow",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 23. Texts and lists have no fixed place, and next year the message has a new field. How SBE copes with both, the mistakes that give a wrong value and no error, and what FIX text adds. Facts are from the sources named.",
      "Welcome to session twenty three: messages that grow. Session five read a tick of sixteen bytes, where every field has its place. Real messages are not so tidy. An order carries an account name, perhaps a list of legs, and next year it will have a field that it does not have today. This session shows how SBE, a binary format made for trading messages, copes with that. Its mistakes are the dangerous kind: a wrong value, and no error. We also look at FIX. Two cases follow, then five questions.",
    ),

    principle(
      "A message does not stay fixed",
      `<p>Session 5's tick had three fields, each at a fixed place. Two things end that comfort.</p>` +
        `<p>First, texts and lists. After an account name of any length, nobody knows where the next field starts.</p>` +
        `<p>Second, time. The sender adds a field next year, and your reader is still this year's.</p>`,
      "In session five, a tick had three fields, and each one had a fixed place, so reading it was one load from memory. Two things end that comfort. The first is a text or a list. Once there is an account name of any length, nobody knows in advance where the next field starts. The second is time. Formats change. The exchange, or another team, adds a field next year, and your reader is still this year's. Or your reader is new, and some senders are still old. A format must handle both. SBE does, as long as you keep its rules.",
    ),
    principle(
      "Three habits",
      `<p>${hl("Follow the header. Keep the order of the schema. Write every field that you send.")}</p>` +
        `<p>Break one, and often nothing fails. You read a value that belongs to another field, or to another order.</p>` +
        `<p>This session charges the rows Decode the tick, 1 µs, and Encode the order, 3 µs. The budget is made up. On our model one order took 10 to 14 ns to write, and 9 to 15 to read. ${SRC_RUN}</p>`,
      "So here is the principle, as three habits. Follow the header. Keep the order of the schema. And write every field that you send. Break one of them, and often nothing fails. You read a value that belongs to another field, or even to another order. In trading, that is worse than a crash. This session charges two rows: decode the tick, one microsecond, and encode the order, three microseconds. The budget is made up. On our model, one order took ten to fourteen nanoseconds to write, and about as long to read, with two texts in it, and it made no garbage.",
    ),

    rule(
      T.header,
      code(javaSnippet(READER, "wrap")) +
        `<p>Four numbers come first: the length of the block of fixed fields, the kind of message, the schema, and its version.</p>` +
        `<p>The rest starts after that length. Take it from the message, not from your own code.</p>`,
      "Rule one: the header says how long. Every message begins with four small numbers. The length of the block of fixed fields. The kind of message. The schema that it belongs to. And the version of that schema. Read the kind first, and choose the reader for it. Then look at this method. It keeps the version, and it works out where the rest of the message starts: after the block, whose length comes from the message. You also have that length as a constant in your own code, and today the two are equal. The first case shows the day when they are not.",
    ),
    rule(
      T.cursor,
      `<p>Fixed fields: any order, as often as you like. Texts and lists start where the part before them ended, so the reader keeps one cursor.</p>` +
        table(
          1,
          "Account first, then note, in the schema.",
          ["You ask for", "You get"],
          [
            ["the note first", "the account"],
            ["the account twice", "the note"],
          ],
        ) +
        `<p>${SRC_CHECK}. SBE asks for texts and lists “in the order in which they appear in the schema”, with “no implicit skipping”. ${SRC_SBE}</p>`,
      "Rule two: there is one cursor for the rest. The fixed fields have known places, so read them in any order, as often as you like. A text or a list starts where the part before it ended. So the reader keeps one cursor, and every text that you read moves it on. Our order has an account, and then a note. Ask for the note first, and you get the account. Ask for the account twice, and the second answer is the note. SBE says so in its own rules. Read texts and lists in the order of the schema, each one, with no implicit skipping. If you do not need the account, you must still step over it.",
    ),
    rule(
      T.checks,
      `<p>Ask the SBE tool for it, and each reader and writer gets a check. Ask in the wrong order, and it throws.</p>` +
        `<p>The checks have “a significant performance overhead”, and SBE expects that teams will enable them “in non-production environments and in their tests”. ${SRC_SBE}</p>` +
        `<p>In Java they are then on by default. So switch them off in production, on purpose.</p>` +
        `<p>Our model has the same switch. With it on, both mistakes of table 1 throw.</p>`,
      "Rule three: use the order checks, in your tests. The SBE tool can build a check into every reader and writer that it makes, if you ask for it. If you ask for the wrong part, it throws, and it names the field. Another call asks whether the writer has written everything. The checks cost time, so SBE expects teams to use them in their tests, and not in production. But in Java, once the checks are built in, they are on by default. So switch them off in production, on purpose, and leave them on everywhere else. Our model has the same switch. With it off, the two mistakes on the last slide give a wrong text in silence. With it on, both throw. Replay one recorded day through your reader with the checks on.",
    ),
    rule(
      T.grow,
      code(javaSnippet(READER, "minQty")) +
        `<p>A new field goes at the end of the block, is optional, and raises the version. An old message does not have it, so the reader answers: none.</p>` +
        `<p>An old reader meets a longer block, and steps over the new bytes. ${SRC_CHECK}</p>`,
      "Rule four: new fields go at the end. Suppose version one adds a minimum quantity. It goes after the last field of the block, it is optional, and the version goes up by one. Now look both ways. A new reader gets an old message. The field is not there, and the bytes in its place belong to the account. So this method looks at the version first, and answers none. An old reader gets a new message. It has never heard of the field, but the header tells it that the block is longer, so it steps over the new bytes, and finds the account. But fields can only be added. If you remove one, or change its size, you need a new kind of message.",
    ),
    rule(
      T.every,
      `<p>You write into the same memory again and again, and nothing clears it. A field that you skip keeps the value of the last message.</p>` +
        `<p>So write every field. For an optional field that you do not use, write its null value: the number that means it was not sent.</p>` +
        `<p>Write an empty text too. Its length of zero takes two bytes, and the reader needs them.</p>`,
      "Rule five: write every field. To make no garbage, you write every order into the same memory, again and again. Nothing clears that memory in between. So a field that you skip does not come out as zero, or as none. It keeps the value of the last message that was there. The second case shows what that can do. For an optional field that you do not use, write its null value, the number that the schema sets aside to say: not sent. Our writer does that for every optional field when it starts a message, and you overwrite the ones you need. The same goes for texts. An empty account still has a length, zero, and it takes two bytes. Leave it out, and the reader takes the next bytes for its length.",
    ),
    rule(
      T.fix,
      `<p>FIX is text. Field 9 comes second, and counts the bytes of the body. Field 10 comes last: the sum of all bytes before it. ${SRC_FIX}</p>` +
        table(
          2,
          "Much the same order.",
          ["", "Binary", "FIX"],
          [
            ["Bytes", "53", "83"],
            ["Time", "10 to 14 ns", "65 to 79 ns"],
            ["Garbage", "0", "0"],
          ],
        ) +
        `<p>${SRC_RUN}. A sketch: a real order has more fields, and two timestamps.</p>` +
        `<p>Write the body first, then the front before it.</p>`,
      "Rule six: FIX has a count and a sum. FIX is still common, and there everything is text. Session nineteen read its fields in place. Writing has one more problem. The second field, number nine, says how many bytes the body has, but you write it before the body. So leave a gap at the front of the buffer. Write the body first. Then you know its length, and you can write the front backwards, into the gap. The last field, number ten, is the sum of all the bytes before it, cut to one byte, and written as three digits. It finds a damaged message, and not a wrong value that you wrote yourself. In place, with no strings, our short FIX order took five to eight times as long as the binary one. A real one is longer: it has sender, target, a sequence number, and two timestamps.",
    ),

    example(
      T.monday,
      env(
        "example",
        "Suppose your reader takes the length of the block from its own constant: 25 bytes. Every test passes. On Monday the exchange moves to version 1, with 29.",
        { number: 1 },
      ) +
        `<p>Price and quantity are still right, so orders flow. But the account's length is now read from the new field.</p>` +
        `<p>A minimum quantity of 100 gives an account of 100 letters. The header had the right length all the time.</p>`,
      "First case: the upgrade on Monday. Suppose your reader takes the length of the block from a constant in its own code: twenty five bytes. It works, and every test passes, because the test messages come from the same version. On Monday the exchange moves to version one, and the block has twenty nine bytes. The price and the quantity are still right, so orders flow, and nothing looks wrong. But the reader looks for the account four bytes too early, right in the new field. We ran this on our model. A minimum quantity of one hundred was read as an account of one hundred letters. And when the new field was not sent, the account came out empty, which is worse, since an empty account looks normal. If you are lucky, the next text has an absurd length, and the reader throws. The header carried the right length all the time.",
    ),
    example(
      T.stale,
      `<p>Suppose order 1 has a minimum quantity of 500. Order 2 has none, and the code simply does not set it.</p>` +
        table(
          3,
          "What the receiver reads in order 2.",
          ["The writer", "Minimum quantity"],
          [
            ["skips the field", "500"],
            ["starts each message clean", "none"],
          ],
        ) +
        `<p>${SRC_CHECK}. A test that sends one order never finds this. Send two, and let the second say less.</p>`,
      "Second case: the last order shows through. Suppose order one has a minimum quantity of five hundred: fill at least that many, or none. Order two has no minimum, and the code simply does not set the field. It seems right, since the field is optional. But both orders were written into the same memory, and the five hundred is still there. The exchange reads order two with a minimum of five hundred. If the order is for three hundred shares, it can never be filled. Nobody sees an error on either side. A test that sends one order will never find this, because the memory of a test starts out clean. So send two orders in your test, and let the second one say less than the first. And let the writer put the null values in when it starts a message.",
    ),

    questionSlide({
      id: "jl23-strange-account",
      heading: "A strange account",
      stem: "Since the exchange's upgrade, prices are right but account names are nonsense. Your reader adds its own block length to find them. What is the fix?",
      options: [
        "Take the length from the header",
        "Read the account first",
        "Change the constant to the new length",
        "Ask the exchange to clear its buffer",
      ],
      answer: 0,
      why: "The header of each message says how long its block is, so the reader finds the account in old and new messages alike. A new constant works until the next upgrade, and it breaks at once on a message of the old version.",
      say: "Since the exchange's upgrade, prices are right, but account names are nonsense. Your reader adds its own block length to find them. What is the fix? Tap the answer you think is right.",
      teaches: heading("Cases", T.monday),
    }),
    questionSlide({
      id: "jl23-note-is-account",
      heading: "The note is the account",
      stem: "A handler needs only the note, so it reads just that. It gets the account's text. The schema has the account first. Why?",
      options: [
        "The note was never written",
        "The byte order is wrong",
        "The version of the message is too old for a note",
        "The cursor was still before the account",
      ],
      answer: 3,
      why: "The reader has one cursor, and a text starts where the part before it ended. It returns the next text, whatever you call it. Read the account first, or step over it.",
      say: "A handler needs only the note, so it reads just that. It gets the account's text. The schema has the account first. Why? Tap the answer you think is right.",
      teaches: heading("Rules", T.cursor),
    }),
    questionSlide({
      id: "jl23-never-filled",
      heading: "Never filled",
      stem: "Some orders for 300 shares reach the exchange with a minimum quantity of 500, which nobody set. They follow larger orders. What went wrong?",
      options: [
        "The exchange uses an older version of the schema",
        "The field kept the last order's value",
        "The checksum was not checked",
        "Two threads wrote the same field",
      ],
      answer: 1,
      why: "The buffer is used again, and nothing clears it. A field that is skipped keeps what the last message wrote. Start each message with the null value in every optional field.",
      say: "Some orders for three hundred shares reach the exchange with a minimum quantity of five hundred, which nobody set. They follow larger orders. What went wrong? Tap the answer you think is right.",
      teaches: heading("Cases", T.stale),
    }),
    questionSlide({
      id: "jl23-a-new-field",
      heading: "A new field",
      stem: "You add a field to a binary order that other teams already read. Where does it go, so that their readers keep working?",
      options: [
        "Next to the field it goes with",
        "At the front of the block, so that all see it",
        "After the last field of the block",
        "In place of a field that nobody uses",
      ],
      answer: 2,
      why: "At the end, every old field keeps its place, and the block length in the header lets an old reader step over the new bytes. Anywhere else, old readers take one field for another.",
      say: "You add a field to a binary order that other teams already read. Where does it go, so that their readers keep working? Tap the answer you think is right.",
      teaches: heading("Rules", T.grow),
    }),
    questionSlide({
      id: "jl23-length-first",
      heading: "The length comes first",
      stem: "Field 9 of a FIX message gives the length of the body, and stands before it. How do you write it with no garbage?",
      options: [
        "Build the body as a String first",
        "Write the body first, after a gap, then the front",
        "Guess it, then fill up the rest of the body with spaces",
        "Leave field 9 out",
      ],
      answer: 1,
      why: "After the body is written, its length is known, and the front can be written backwards into the gap. A String makes garbage and a copy, and field 9 must be there, as the second field.",
      say: "Field nine of a FIX message gives the length of the body, and stands before it. How do you write it with no garbage? Tap the answer you think is right.",
      teaches: heading("Rules", T.fix),
    }),
  ],
};

export default deck;
