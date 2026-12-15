import {
  code,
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
 * Session 16 of the Java for low-latency trading course: the inside of a map with primitive keys.
 * Principle: keep the entries in the arrays themselves; the price is empty slots, and rules about
 * them. Rules: walk to the next slot, keep the table part empty, know what the size argument
 * means, choose the value that says missing, remove without leaving a hole, and call the map by
 * its own type. Cases: ids that share their low bits, and an order lost by a careless remove. It
 * charges the budget row "Update the book". Every fact is in
 * `java-low-latency/sources-14-16.md`; the Java, a model and not a library, is in
 * `java/lowlatency/probing`.
 */

const MAP = "lowlatency/probing/LongMap.java";
const LOST = "lowlatency/probing/LostOrder.java";

const SRC_COUNT = `<span class="small">Counted on this session's model</span>`;
const SRC_MIXED = `<span class="small">Counted on our model, and with Agrona's and fastutil's mixing</span>`;
const SRC_AGRONA = `<span class="small">Agrona, source code</span>`;
const SRC_RAN = `<span class="small">Agrona and fastutil, run on Java 25</span>`;
const SRC_README = `<span class="small">Agrona README</span>`;
const SRC_BOTH = `<span class="small">Agrona and fastutil, source code</span>`;

/** The titles of the slides that the questions name in `teaches`. */
const T = {
  walk: "Walk to the next slot",
  load: "Keep it part empty",
  size: "Slots, or entries?",
  missing: "Choose what missing means",
  remove: "Remove without a hole",
  type: "Call it by its own type",
  bits: "Ids that end the same",
  lost: "The lost order",
} as const;

const deck: DeckSource = {
  id: "java-low-latency-16-primitive-maps",
  version: 1,
  title: "Inside a primitive map",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 16. A map with primitive keys has no nodes and no boxes. How a lookup walks, why the table must stay part empty, and the traps in sizing, removing and typing it. Facts are from the sources named.",
      "Welcome to session sixteen, inside a map with primitive keys. Session fourteen showed what the standard map costs. A primitive map has no nodes and no boxed keys, but it has rules of its own. This session shows how a lookup walks, why the table must stay part empty, and the traps in sizing it, removing from it and declaring it. Two cases show what goes wrong. Then five questions.",
    ),

    principle(
      "No nodes, no boxes",
      `<p>A standard map follows pointers: from slot to node, from node to key. Session 14 counted 56 bytes for each new order.</p>` +
        `<p>Agrona, a library for this work, has maps with “Open addressing and linear probing with int/long primitive keys”. ${SRC_README}</p>` +
        `<p>Open addressing: the entries sit in the table itself. A put makes no object, unless the table must grow.</p>`,
      "A standard map follows pointers, from the slot to a node, and from the node to the key. Session fourteen counted fifty six bytes for each new order. Libraries such as Agrona do it another way. Its README describes maps with open addressing and linear probing. Open addressing means that the entries sit in the table itself: the keys in one array, the orders in another. There is no node, and the key is a plain long. So a put makes no object, unless the table must grow, and a lookup reads an array in order, which session two showed is what the processor likes.",
    ),
    principle(
      "You pay in empty slots",
      `<p>${hl("Keep the entries in the table itself. The price is empty slots, and you must know the rules about them.")}</p>` +
        `<p>An empty slot is what ends a search. Too few of them, and searches get long.</p>` +
        `<p>This session charges the row Update the book: 2 µs. The budget is made up.</p>`,
      "Here is the principle. Keep the entries in the table itself, and pay for it in empty slots. An empty slot is not waste. It is the thing that ends a search. If there are too few of them, searches get long. If one appears in the wrong place, a search ends too soon. Most of the rules in this session are about those empty slots. It charges the row called update the book, two microseconds, and remember that the budget is made up.",
    ),

    rule(
      T.walk,
      code(javaSnippet(MAP, "get")) +
        `<p>The id picks a first slot. The walk ends at the id, or at an empty slot.</p>`,
      "Rule one: walk to the next slot. This is the whole lookup, from our own small model. The order id picks a first slot. If that slot holds another order, step to the next one, and wrap around at the end of the table. The walk stops when it finds the id, or when it meets an empty slot, which means that the id is not there. Two ids that want the same slot end up in the same run of full slots. Notice what decides the cost: how far you walk before you meet the id, or an empty slot.",
    ),
    rule(
      T.load,
      table(
        1,
        "Slots read by one lookup, random ids.",
        ["Table full", "Found", "Missing"],
        [
          ["50%", "1.5", "2.5"],
          ["65%", "1.9", "4.6"],
          ["75%", "2.5", "8.5"],
          ["90%", "5.5", "50"],
        ],
      ) +
        `<p>${SRC_COUNT}</p>` +
        `<p>A missing id is the costly one: it walks to the end of the run. Our guidance: stay near half full.</p>`,
      "Rule two: keep it part empty. We counted the slots that one lookup reads in our model, with random ids. When the table is half full, finding an id reads one or two slots, and a missing one two or three. At ninety percent, finding an id reads five or six, but looking for a missing one reads fifty. Full slots join into long runs, and a missing id has to walk to the end of its run. So the cost does not rise gently. It climbs steeply near the top. Our guidance: stay near half full, and pay with memory.",
    ),
    rule(
      T.size,
      `<p>You build a map with the number 1,000. What did you ask for?</p>` +
        table(
          2,
          "The same number, two meanings.",
          ["Library", "1,000 means"],
          [
            ["Agrona", "slots: it grows at entry 666"],
            ["fastutil", "entries: it holds 1,000"],
          ],
        ) +
        `<p>${SRC_BOTH}, at their default load. Agrona takes the load beside the size. One number alone, in its long to long map, is the missing value.</p>`,
      "Rule three: know whether the number means slots or entries. Build a map with the number one thousand. In Agrona's source, that number is the size of the table. It becomes one thousand and twenty four slots, and at the default load of sixty five percent the map grows at entry six hundred and sixty six. You pass the load yourself. And in its map from long to long, one number on its own is not a size at all: it is the value that means missing. In fastutil, the same number is the count of entries you expect, and the table is made big enough for them. Read it in your own library. A primitive map that grows moves every entry in one put, as in session fourteen.",
    ),
    rule(
      T.missing,
      `<p>A map from id to quantity returns a plain long. It cannot return null for an unknown id.</p>` +
        `<p>So one value must mean missing. fastutil answers 0 unless you change it, and an unknown order looks like an order with nothing filled.</p>` +
        `<p>Agrona makes you choose the value, and refuses to store it. ${SRC_RAN}</p><p>Choose one that can never be real, such as the smallest long.</p>`,
      "Rule four: choose what missing means. A map from order id to filled quantity returns a plain long, and a plain long cannot be null. So one value has to mean that the id is not there. In fastutil it is zero, unless you change it. Then an order the map has never heard of looks exactly like an order with nothing filled. No error is raised, and the wrong number moves on. In Agrona you choose the value when you build the map, and a put of that value throws an exception. In both, pick a value that can never be real, such as the smallest long there is.",
    ),
    rule(
      T.remove,
      `<p>An empty slot ends a search. So a remove must not just empty the slot: ids that walked past it would vanish.</p>` +
        `<p><b>Shift back</b>: move later entries of the run into the gap. Agrona does this. ${SRC_AGRONA}</p>` +
        `<p><b>Mark it removed</b>: searches walk past the mark. But marks fill the table, so busy maps must be rebuilt.</p>`,
      "Rule five: remove without leaving a hole. An empty slot ends a search. So if a remove simply empties the slot, every id that once walked past it can no longer be found. There are two good ways. The first is to shift later entries of the run back into the gap. Agrona does this, and the table stays clean. The second is to mark the slot as removed, so that searches walk past it. But the marks fill the table, so a map where orders come and go all day must be rebuilt from time to time.",
    ),
    rule(
      T.type,
      `<p>The method that takes a plain long exists only on the map's own class.</p>` +
        `<p>Declare the field as the standard Map type, and each call goes through the method that takes an object. The key is boxed again.</p>` +
        `<p>The compiler may remove the box, as in session 15. Declare the map's own class, and there is no box to remove.</p>`,
      "Rule six: call the map by its own type. The method that takes a plain long exists only on the map's own class. If you declare the field with the standard map interface, the only method it knows takes an object, so every order id is boxed again. You swapped the map and kept the garbage. The compiler may remove the box, but session fifteen showed that you cannot count on it. So declare the field, the parameter and the local variable with the map's own class. Then there is no box to remove.",
    ),

    example(
      T.bits,
      `<p>Suppose a gateway packs its own number into the low 10 bits of each id. This one is number 0, so all 500 live ids are multiples of 1,024.</p>` +
        table(
          3,
          "500 such ids in 1,024 slots.",
          ["First slot from", "Slots read"],
          [
            ["the id's low bits", "250, worst 500"],
            ["the id, mixed", "1 to 1.5"],
          ],
        ) +
        `<p>${SRC_MIXED}. Unmixed, every id wants one slot. Good libraries mix. Test with your real ids.</p>`,
      "First case: ids that end the same. Suppose a gateway packs its own number into the low ten bits of every order id. This one is number zero, so all five hundred live ids are multiples of one thousand and twenty four. If the map takes its first slot straight from those low bits, every id wants the same slot. We counted two hundred and fifty slots read on average, and five hundred at worst. When the id is mixed first, so that every bit counts, it was between one and one and a half, in our model and with the mixing of Agrona and fastutil. Good libraries mix. Test yours with ids from production, not with random ones.",
    ),
    example(
      T.lost,
      code(javaSnippet(LOST, "lost")),
      "Second case: the lost order. This is a table of eight slots, in our model, with no mixing. Order one sits in slot one. Order nine also wants slot one, so it sits in slot two. Now a careless remove empties slot one, and moves nothing. Look for order nine. The search starts at slot one, finds it empty, and stops. The order is live on the exchange, it is still in the array, and the map says that it does not exist. The correct remove shifts order nine back into the gap, and then the lookup finds it.",
    ),

    questionSlide({
      id: "jl16-unknown-ids",
      heading: "Unknown ids are slow",
      stem: "A primitive map is 90 percent full. Known ids are fast enough, but unknown ids are very slow. What is the fix?",
      options: [
        "Boxed keys",
        "A bigger table",
        "Fewer lookups of known ids",
        "A different missing value",
      ],
      answer: 1,
      why: "An unknown id walks to the end of its run, and runs get long in a full table: about 50 slots at 90 percent, against 2.5 at half full. More empty slots end the walk sooner.",
      say: "A primitive map is ninety percent full. Known ids are fast enough, but unknown ids are very slow. What is the fix? Tap the answer you think is right.",
      teaches: heading("Rules", T.load),
    }),
    questionSlide({
      id: "jl16-sized-for-the-day",
      heading: "Sized for the day",
      stem: "An Agrona map is built with the number 1,000, at its default load, for 1,000 live orders. What happens?",
      options: [
        "It holds them as built",
        "It refuses the last ones",
        "It boxes the extra ids",
        "It grows before 1,000",
      ],
      answer: 3,
      why: "In Agrona the number is slots, not entries. 1,000 becomes 1,024 slots, and at a load of 65 percent the map grows at entry 666. Ask for more slots than orders.",
      say: "An Agrona map is built with the number one thousand, at its default load, for one thousand live orders. What happens? Tap the answer you think is right.",
      teaches: heading("Rules", T.size),
    }),
    questionSlide({
      id: "jl16-zero-filled",
      heading: "Zero filled",
      stem: "A map from order id to filled quantity answers 0 for an id it has never seen. What is the danger?",
      options: [
        "It looks like a real order",
        "The zero is boxed each time",
        "The lookup walks too far",
        "The map grows for that id",
      ],
      answer: 0,
      why: "A live order with nothing filled also answers 0, so the caller cannot tell them apart. Let a value that can never be a quantity mean missing.",
      say: "A map from order id to filled quantity answers zero for an id it has never seen. What is the danger? Tap the answer you think is right.",
      teaches: heading("Rules", T.missing),
    }),
    questionSlide({
      id: "jl16-gone-after-remove",
      heading: "Gone after a remove",
      stem: "A home-made primitive map loses a live order just after a different order is removed. What is the likely bug?",
      options: [
        "The removed id was boxed",
        "The table was too large",
        "The remove left a hole",
        "The two ids were equal",
      ],
      answer: 2,
      why: "The live order had walked past the slot that was emptied. Now its search stops at the hole. A remove must shift later entries back, or mark the slot as removed.",
      say: "A home made primitive map loses a live order just after a different order is removed. What is the likely bug? Tap the answer you think is right.",
      teaches: heading("Cases", T.lost),
    }),
    questionSlide({
      id: "jl16-boxes-are-back",
      heading: "The boxes are back",
      stem: "A team swaps in a primitive map, but boxed ids still show in the profile. The field is declared as the standard Map. The fix?",
      options: [
        "Make the table bigger",
        "Mix the ids before each call",
        "Box each id once and keep it",
        "Declare the map's own class",
      ],
      answer: 3,
      why: "Through the standard interface each call takes an object, so the id is boxed. The method that takes a plain long is only on the map's own class.",
      say: "A team swaps in a primitive map, but boxed ids still show in the profile. The field is declared as the standard map. What is the fix? Tap the answer you think is right.",
      teaches: heading("Rules", T.type),
    }),
  ],
};

export default deck;
