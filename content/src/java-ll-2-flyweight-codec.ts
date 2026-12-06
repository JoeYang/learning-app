import {
  code,
  env,
  figure,
  hl,
  questionSlide,
  slide,
  steps,
  table,
  titleSlide,
  type DeckSource,
} from "@joes-learning-app/kits";
import { ENGINE, TRACK, VOICE, javaSnippet } from "./java-ll/common";

const ORDER = "lowlatency/codec/NewOrderCodec.java";

/** One message on the wire: an 8-byte header, a block of fixed fields, then groups, then variable data. */
const LAYOUT = `<svg viewBox="0 0 640 96" width="640" role="img" aria-label="One message laid out left to right: a header of four fields, a block of fixed fields, repeating groups, and variable data.">
<rect class="part on" x="2" y="22" width="52" height="34"/><text x="28" y="44" text-anchor="middle">block</text>
<rect class="part on" x="54" y="22" width="52" height="34"/><text x="80" y="44" text-anchor="middle">tmpl</text>
<rect class="part on" x="106" y="22" width="52" height="34"/><text x="132" y="44" text-anchor="middle">schema</text>
<rect class="part on" x="158" y="22" width="52" height="34"/><text x="184" y="44" text-anchor="middle">vers</text>
<rect class="part" x="210" y="22" width="200" height="34"/><text x="310" y="44" text-anchor="middle">fixed fields</text>
<rect class="part" x="410" y="22" width="110" height="34"/><text x="465" y="44" text-anchor="middle">groups</text>
<rect class="part" x="520" y="22" width="118" height="34"/><text x="579" y="44" text-anchor="middle">variable data</text>
<text x="106" y="82" text-anchor="middle">header, 8 bytes</text>
<text x="310" y="82" text-anchor="middle">block length bytes</text>
</svg>`;

const deck: DeckSource = {
  id: "java-ll-2-flyweight-codec",
  version: 2,
  title: "Flyweight over a buffer: zero-copy codecs",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Read a message where the network put it: one reusable decoder, fixed offsets, no parse step. The layout of an SBE style message, versioning, and the stale view trap.",
      "Welcome to session two of five. Last time we kept allocation off the hot path with a pool. This time we remove another cost: the copy that turns bytes into objects. We will look at the flyweight idea, at how a message in the style of Simple Binary Encoding is laid out, at how a schema grows without breaking old readers, and at the one trap that catches everyone: the stale view. Five questions will check you.",
    ),
    slide(
      "Parse, or view?",
      table(
        1,
        "Two ways to read a message.",
        ["What", "Parse into objects", "Flyweight view"],
        [
          [
            "Allocation",
            "an object for each message",
            "none: one decoder is reused",
          ],
          ["Copying", "bytes become fields", "bytes stay in the buffer"],
          [
            "A field costs",
            "paid up front, read or not",
            "one load, when it is read",
          ],
        ],
      ),
      "There are two ways to read a message. You can parse it: read the bytes, build an object, fill its fields, hand it on. Every message costs an allocation, and every field is copied, whether anyone reads it or not. Or you can view it. The bytes stay where they landed in your receive buffer, or in the mapped file, with no copy after that one, and you read a field only when you need it, with one load at a known offset. Zero copy means exactly that: no intermediate object, and no copy of the bytes. It only works if every field is at an offset you can compute, and that is why these formats are fixed width. Protocol Buffers, with its variable length integers, cannot be read this way.",
    ),
    slide(
      "The flyweight",
      env(
        "definition",
        `A ${hl("flyweight")} is one reusable object that holds a buffer and an offset. Pointing it at a message is a call to wrap. Each getter is a load at the offset plus a constant.`,
        { number: 1 },
      ) + code(javaSnippet(ORDER, "decoder-wrap")),
      "A flyweight is a single object that holds only a buffer and an offset. You point it at a message with wrap, and then every getter is one load at the offset plus a constant. Here is wrap on the decoder of our new order message. It checks that the buffer is little endian, remembers the offset, and remembers the block length that the header gave it. It returns itself, so calls chain. Nothing is allocated. You make the decoder once, and you wrap it again for every message. Real generated code from the Simple Binary Encoding tool works the same way, over the Agrona direct buffer instead of a plain byte buffer.",
    ),
    slide(
      "Reading a field",
      code(javaSnippet(ORDER, "decoder-fields")) +
        `<p>Order id at offset 0, price at offset 8. The price is a fixed-point count of one ten-thousandth, so 101.25 is 1,012,500.</p>`,
      "Reading a field is one absolute get at the start of the block plus a constant. The order id is a long at offset zero. The price is a long at offset eight. There is no parsing, no loop and no allocation. The price is fixed point: a whole number of ten thousandths, so a hundred and one point two five is one million, twelve thousand, five hundred. Bounds are checked by the byte buffer on every get. The cost is one load, plus that check, and the field is only read if you ask for it.",
    ),
    slide(
      "How a message is laid out",
      figure(
        LAYOUT,
        1,
        "A message, left to right. The header comes first and says how long the fixed block is.",
      ) +
        `<p>Header: block length, template id, schema id, version. Four unsigned 16-bit fields.</p>`,
      "Here is the layout, in the style of Simple Binary Encoding. Every message starts with a header of four unsigned sixteen bit fields. The block length says how many bytes of fixed fields follow. The template id says which message this is. The schema id says which schema defines it. And the version says which release of that schema wrote the message. After the header comes the block of fixed fields, then any repeating groups, and then variable length data. A reader looks at the template id, picks the decoder for that message, wraps it, and reads.",
    ),
    questionSlide({
      id: "codec-1-header",
      heading: "Which field?",
      stem: "A reader wants to step over the fixed fields of a message. Which header field tells it how long they are?",
      options: [
        "Template id: says which message type follows",
        "Block length: says how long the fixed part is",
        "Schema id: says which schema defines the layout",
        "Version: says which release of the schema wrote it",
      ],
      answer: 1,
      why: "The block length is the size of the fixed block. The template id picks the message, the schema id picks the schema, and the version says which release wrote it. Only the block length tells a reader where the fixed fields end.",
      say: "A reader wants to step over the fixed fields of a message. Which header field tells it how long they are? Tap the answer you think is right.",
    }),
    slide(
      "Fixed, then groups, then variable data",
      steps([
        "Fixed fields: at fixed offsets in the block.",
        "Repeating groups: a small header with the entry size and the count, then the entries.",
        "Variable data: a length, then that many bytes.",
      ]) +
        env(
          "note",
          "Read and write in this order. Only fixed fields have known offsets. After the first group or variable field, the next one starts wherever the lengths say.",
        ),
      "The order inside a message is strict. First the fixed fields, each at a fixed offset in the block. Then repeating groups. Each group starts with a small header that holds the size of one entry and the number of entries, followed by the entries themselves. Then variable length data: a length, and then that many bytes. This is why you must read and write in order. Only the fixed fields have offsets that you know in advance. Once you reach a group or a variable field, where the next one starts depends on the lengths before it. So the codec keeps a limit, a cursor, and each read moves it forward. Our example message has fixed fields and one variable field, the account name.",
    ),
    slide(
      "Variable data and the limit cursor",
      code(javaSnippet(ORDER, "decoder-var")) +
        `<p>Read the length at the limit. Copy the bytes. Move the limit past them.</p>`,
      "Here is the variable field, the account name. The length is a sixteen bit prefix at the limit. The method copies that many bytes after the prefix into your array, and moves the limit past both. After it runs, the limit is the start of the next message, so a reader can walk a buffer of messages back to back, which is exactly what the check class for this session does. Fixed fields can be read in any order, because their offsets are known. But variable data cannot be skipped without reading its length.",
    ),
    questionSlide({
      id: "codec-2-order",
      heading: "Why in order?",
      stem: "Why must the variable data of a message be read in order?",
      options: [
        "A byte buffer forbids random access past the block",
        "The JIT cannot inline reads that are out of order",
        "Little-endian numbers can only be read one after another",
        "Each variable field starts where the one before ends",
      ],
      answer: 3,
      why: "Fixed fields have offsets known from the schema. A variable field starts after the previous one ends, and its length is in the data, so a reader has to walk the lengths in order. A buffer allows absolute reads anywhere.",
      say: "Why must the variable data of a message be read in order? Tap the answer you think is right.",
    }),
    slide(
      "Versioning by block length",
      code(javaSnippet(ORDER, "decoder-version")) +
        env(
          "note",
          "Add a field only at the end of the block. Never move one, never change its type. An old reader steps over what it does not know; a new reader sees null.",
        ),
      "Now versioning. In version one, the block was twenty five bytes. Version two added the time in force field in byte twenty five, so the block is twenty six. A field is only ever added at the end of the block, and none is moved or retyped. An old reader, built for version one, reads the fields it knows, and uses the block length from the header, not its own constant, to find where the block ends. So it steps over the new byte without knowing it exists. A new reader on an old message sees a block that is too short for the new field, and returns the null value. The code here is that check. Rules like these let senders and readers upgrade in any order.",
    ),
    questionSlide({
      id: "codec-3-version",
      heading: "An old reader, a new message",
      stem: "A version 2 sender adds a field at the end of the block. A reader built for version 1 receives the message. How does it find the variable data?",
      options: [
        "It adds its own compiled block length, 25, to the block start",
        "It adds the block length from the header to the block start",
        "It reads the version field and refuses the message",
      ],
      answer: 1,
      why: "The header carries the sender's block length, 26 here. The old reader steps over the block by that length and ignores the byte it does not know. Using its own constant of 25 would land one byte early, in the middle of the new field.",
      say: "A version two sender adds a field at the end of the block. A reader built for version one receives the message. How does it find the variable data? Tap the answer you think is right.",
    }),
    slide(
      "Two details that bite",
      table(
        2,
        "Byte order and price.",
        ["Detail", "Rule"],
        [
          [
            "Byte order",
            "SBE defaults to little-endian. A new byte buffer is big-endian, so set the order. Our codec refuses a buffer with the wrong one.",
          ],
          [
            "Price",
            "A scaled integer, not a double. Most decimal prices, such as 100.10, have no exact double.",
          ],
        ],
      ),
      "Two details that bite. The first is byte order. Simple Binary Encoding defaults to little endian, which is also what x86 and the usual ARM servers use natively. But a new Java byte buffer is big endian until you say otherwise, and nothing warns you. The values come out wrong, but plausible. So the codec checks the order when you wrap, and refuses a buffer that has the wrong one. The second is price. Carry it as a scaled integer. Most decimal prices, such as one hundred point one zero, have no exact binary double, so two prices that should be equal can compare unequal, and sums drift. Integers are exact, so equal prices always compare equal.",
    ),
    questionSlide({
      id: "codec-4-price",
      heading: "Why an integer price?",
      stem: "Why carry a price as a scaled integer rather than a double?",
      options: [
        "A byte buffer cannot hold a double at an unaligned offset",
        "Integers are immune to the byte order of the wire format",
        "Most decimals have no exact double, so equals may differ",
        "Doubles take twice the room on the wire as a long does",
      ],
      answer: 2,
      why: "Binary floating point cannot hold most decimals exactly, for example 100.10, so arithmetic and equality are unreliable. A scaled integer is exact. Both a long and a double are eight bytes, and both have a byte order.",
      say: "Why carry a price as a scaled integer rather than a double? Tap the answer you think is right.",
    }),
    slide(
      "The stale view",
      steps([
        "A decoder is wrapped on message 1. It reads id 1.",
        "The buffer is reused: message 2 is written in the same place.",
        "The same decoder now reads id 2. No error.",
      ]) +
        env(
          "warning",
          "A flyweight is a view, not a copy. Anything that holds one after the bytes change, or after it is wrapped elsewhere, reads the wrong message.",
        ),
      "Now the trap. A flyweight is a view, not a copy. Suppose a decoder is wrapped on message one and reads order id one. Then the receive buffer is reused, and message two is written in the same place. The same decoder, still wrapped at the same offset, now reads order id two. No exception, no warning, just the wrong order. The same thing happens if you wrap the decoder on the next message while something still holds it. The fix is a rule: copy out what you need, as primitives or into your own state, before the next wrap or before the buffer is reused. Never let a wrapped flyweight outlive its callback: do not hand it to a queue, another thread, or anything that runs later.",
    ),
    questionSlide({
      id: "codec-5-stale",
      heading: "After the buffer was reused",
      stem: "A handler keeps the decoder and reads the order id later, after the buffer has been refilled with the next message. What happens?",
      options: [
        "It reads whatever is now at that offset, with no error",
        "It throws, because the buffer has moved on",
        "It reads the old id, because the decoder cached it",
        "It reads zero, because the old bytes were cleared",
      ],
      answer: 0,
      why: "The decoder holds a buffer and an offset, and reads the bytes on each call. If the same bytes now hold another message, it reads that message, silently. A value copied into a local variable earlier is safe.",
      say: "A handler keeps the decoder and reads the order id later, after the buffer has been refilled with the next message. What happens? Tap the answer you think is right.",
    }),
    slide(
      "Rules for a flyweight",
      steps([
        "Set the byte order, and check it in wrap.",
        "Read fixed fields by offset, the rest in order.",
        "Add fields only at the end of the block.",
        "Copy out before the next wrap or reuse.",
        "One decoder for each thread.",
      ]),
      "The rules, then. Set the byte order, and check it when you wrap. Read the fixed fields by offset, and everything after them in order. Add new fields only at the end of the block, and use the block length from the header. Copy out what you need before the next wrap or before the buffer is reused. And give each thread its own decoder, because a flyweight has mutable state. In the next session we put these messages into a ring buffer, and look at how a producer and a consumer can share it without a lock.",
    ),
  ],
};

export default deck;
