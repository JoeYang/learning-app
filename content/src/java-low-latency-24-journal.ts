import {
  code,
  env,
  hl,
  questionSlide,
  steps,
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
 * Session 24 of the Java for low-latency trading course: writing the log of session 12 to a file.
 * Principle: writing is cheap, being safe is not, so say what "written" means. Rules: the length
 * last, where the bytes are after a write, what a force costs and how to share it, a file that is
 * prepared ahead, a full disk, and a replay that stops at the first bad record. Cases: what three kinds
 * of crash take, and a new file at the busiest moment. The journal is written beside the path, as
 * session 12 decided, so it charges no row. Every fact is in `java-low-latency/sources-23-25.md`;
 * the Java, a model, is in `java/lowlatency/journal`.
 */

const SEGMENT = "lowlatency/journal/Segment.java";

const SRC_RUN = `<span class="small">Measured on Java 25, one machine</span>`;
const SRC_CHECK = `<span class="small">Run on our model</span>`;
const SRC_FSYNC = `<span class="small">Linux manual, fsync</span>`;
const SRC_CQ = `<span class="small">Chronicle Queue, README</span>`;

/** The titles of the slides that the questions name in `teaches`. */
const T = {
  last: "Write the length last",
  where: "Written is not yet safe",
  force: "Share the cost of a force",
  touch: "Prepare the next file",
  full: "A full disk",
  replay: "Stop at the first bad record",
  crash: "Three ways to die",
  open: "A new file at the open",
} as const;

const deck: DeckSource = {
  id: "java-low-latency-24-journal",
  version: 1,
  title: "The journal",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 24. The log that a replay needs must be in a file. Writing to it is cheap. Knowing that it is safe is not. Mapped files, force, the stall inside a plain write, a full disk, and where a replay stops. Facts are from the sources named.",
      "Welcome to session twenty four: the journal. Session twelve built everything on a log. This session writes that log to a file. Appending a message turns out to be very cheap. Knowing that a power cut cannot take it is not. And a plain write to memory can stall. Six rules, then two cases, and five questions.",
    ),

    principle(
      "What does written mean?",
      `<p>A journal is a file that only grows at its end. Every message goes in once, in order, and never changes.</p>` +
        `<p>Suppose a client asks: is my order recorded? There are three honest answers.</p>` +
        table(
          1,
          "Each survives more than the one before.",
          ["Recorded means", "It survives"],
          [
            ["in kernel memory", "your process dies"],
            ["on this disk", "a power cut"],
            ["elsewhere too", "this machine is lost"],
          ],
        ),
      "A journal is a file that only grows at its end. Every message goes in once, in the order in which it came, and it never changes. Suppose a client asks whether an order is recorded. There are three honest answers. It may be in the memory of the operating system: then it survives if your process dies. It may be on the disk: then it survives a power cut. Or it may be on other machines as well: then it survives the loss of this one. Trouble starts when a team has the first, and thinks that it has the second.",
    ),
    principle(
      "Writing is cheap, safety is not",
      `<p>${hl("Appending is cheap. Being safe means waiting. So decide what “written” means, and take the wait off the hot thread.")}</p>` +
        `<p>Our engine hands each event to a journal thread, through a ring, and does not wait (session 12).</p>` +
        `<p>So the journal charges no row of the budget. The price: a crash of the machine can take the last moments.</p>`,
      "So here is the principle. Appending to a journal is cheap. Being safe means waiting, for a disk or for another machine. So decide what written means in your system, and take the wait off the hot thread. Our engine does this as session twelve decided. It hands each event to a journal thread, through a ring, and does not wait. So the journal charges no row of our budget. That choice has a price: if the machine dies, the last moments may be missing. If your rules do not allow that, then wait for the journal before an order goes out. That is what LMAX did.",
    ),

    rule(
      T.last,
      code(javaSnippet(SEGMENT, "append")) +
        `<p>The file is mapped into memory, so an append is a copy and not a system call. A record is its length, a checksum and its bytes.</p>` +
        `<p>The length goes in last. Zero means: nothing here yet.</p>`,
      "Rule one: write the length last. Our journal is a file that is mapped into memory. So an append is a plain copy, with no system call. Into a new file, it took about thirty nanoseconds for a record of a hundred and twenty eight bytes, against more than three hundred for a write through a file channel. A record is its length, a checksum, and its bytes. First the bytes and the checksum go in. The length goes in last, with the ordered write from session six. A new file is full of zeros, and a length of zero means that nothing is here yet. So a reader that sees a length knows that everything behind it is complete. And if the process dies in the middle of an append, there is no length, so the half record does not exist.",
    ),
    rule(
      T.where,
      `<p>After an append, the bytes are in the kernel's memory, and not on the disk.</p>` +
        `<p>If your process dies, they are safe. Our check stops a JVM at once after 1,000 appends, and a new one reads all 1,000. ${SRC_CHECK}</p>` +
        `<p>If the machine loses power, they may be gone. Only a force makes the disk hold them: it “blocks until the device reports that the transfer has completed”. ${SRC_FSYNC}</p>` +
        `<p>For a new file, force its directory too.</p>`,
      "Rule two: written is not yet safe. After an append, the bytes are in the memory of the operating system. It will write them to the disk some time later. If only your process dies, nothing is lost, because that memory does not belong to your process. We checked it. One JVM appended a thousand messages, and was stopped at once. A new one read all thousand. But if the machine loses power, they may be gone. Only a force makes sure: it waits until the device says that it is done. One detail is easy to miss. The manual says that forcing a new file does not cover its name in the directory. Force the directory as well.",
    ),
    rule(
      T.force,
      table(
        2,
        "A record of 128 bytes.",
        ["What you do", "Per record"],
        [
          ["append only", "about 30 ns"],
          ["append, then force", "0.5 ms"],
          ["100 appends, one force", "5 to 8 µs"],
        ],
      ) +
        `<p>${SRC_RUN}. Yours will differ: measure your own disk.</p>` +
        `<p>So force once for all that has come since the last one. Or count a message as safe when other machines have it.</p>`,
      "Rule three: share the cost of a force. On our disk, an append took some nanoseconds, and a force took half a millisecond. Now and then one took over twenty milliseconds. But a force for a hundred records took hardly longer than a force for one. So let the journal thread work in batches. It appends everything that has come, forces once, and only then says: everything up to this number is safe. While it waits, the next batch collects by itself. The other way is to ask other machines as well. Send each message to them, and call it safe when enough of them have it. Aeron Cluster works like this: its services get a message once a majority has recorded it to its storage.",
    ),
    rule(
      T.touch,
      code(javaSnippet(SEGMENT, "fill")) +
        `<p>The first write to new memory of a file waits for the kernel. Ours gave 128 KB at a time: one append in 1,000 took over 10 µs. ${SRC_RUN}</p>` +
        `<p>So a helper fills the next file, forces it, and maps it.</p>`,
      "Rule four: prepare the next file. A mapped file starts with no memory behind it. The first write to each new piece must wait while the kernel finds some. Our kernel handed out a hundred and twenty eight kilobytes at a time, and one append in a thousand paid more than ten microseconds. So cut the journal into files of a fixed size, and let a helper thread prepare the next one. It fills the file with zeros, as this code does, and forces it, so that the zeros are on the disk. Then it maps the file, and hands it over. Do not leave out that force. A file that is only filled is full of work for the disk, and your first force must do all of it. For a file of a hundred and twenty eight megabytes, that took about a hundred milliseconds.",
    ),
    rule(
      T.full,
      `<p>A new file of 1 GB takes no disk until you write to it. So it may look ready, with no room behind it.</p>` +
        `<p>A copy into mapped memory cannot report an error: the append throws an InternalError. Chronicle Queue warns that “the JVM can crash”. ${SRC_CQ}</p>` +
        `<p>A write call can report it. So watch the free space, and let the helper meet the full disk first.</p>`,
      "Rule five: plan for a full disk. When you create a file and set its size to a gigabyte, it takes no disk. The space is found only when you write. An ordinary write call then throws an exception, which you can catch. But an append to a mapped file is a copy into memory, and a copy has no way to report an error. Linux sends the process a signal, and Java turns it into an internal error, in the middle of your code. We saw it when we cut a mapped file short. Chronicle Queue warns that the JVM can even crash. So the first guard is to watch the free space, and to alert early. The second is the helper. It fills the next file with ordinary writes, so it gets the exception, while there is still room in the present file.",
    ),
    rule(
      T.replay,
      `<p>A power cut can keep a length and lose its bytes, since the kernel writes pages to the disk in any order.</p>` +
        steps([
          "Read a length. Zero: this is the end.",
          "Check that it fits in the file, and that the checksum matches.",
          "At the first record that fails, stop. Clear the rest, and go on from there.",
        ]) +
        `<p>Never skip a bad record. A state with a hole in it is a wrong state.</p>`,
      "Rule six: stop at the first bad record. Writing the length last protects you when the process dies. It does not protect you from a power cut. The kernel writes pages to the disk in any order it likes. So the page with the length may be there, while the page with the bytes is not. That is what the checksum is for. On a restart, read record by record. Stop at a length of zero, at one that does not fit, or at a checksum that does not match. Keep a copy of the file, and then clear everything behind that point, or an old record could appear to follow a new one after the next crash. And never skip a bad record to save the ones behind it. A state with a hole in it is a wrong state: session twelve.",
    ),

    example(
      T.crash,
      env(
        "example",
        "Suppose 50,000 events a second, and a force that finishes every 2 ms.",
        { number: 1 },
      ) +
        table(
          3,
          "What can be missing after the restart.",
          ["What died", "Missing"],
          [
            ["the JVM", "one batch: 100 events"],
            ["the power", "two batches: 200 events"],
            ["the disk", "everything, without a second machine"],
          ],
        ) +
        `<p>Know these three for your own system.</p>`,
      "First case: three ways to die. Suppose fifty thousand events a second, and a journal thread whose force finishes every two milliseconds. While it waits for a force it does not append, so the next hundred events collect in the ring. If the JVM dies, the operating system still has every append. Only what was in the ring is missing: up to one batch. If the power goes, you can also lose the batch that was being forced: four milliseconds, two hundred events. If the disk dies, you lose the whole journal, unless another machine has it. And count with your slowest force, not the usual one: at twenty milliseconds, a thousand events collect in the ring. If an order went out, and the event that caused it is in the missing part, then the exchange knows about an order that you do not. So after a restart, ask the exchange for your open orders.",
    ),
    example(
      T.open,
      `<p>Suppose the journal starts a new file every gigabyte, and the thread that appends creates it itself.</p>` +
        table(
          4,
          "With a force after each 100 appends.",
          ["The file was", "Over 10 µs, in a million", "First force"],
          [
            ["new", "1,600 to 2,100", "3 to 19 ms"],
            ["prepared", "200 to 1,400", "&lt; 1 ms"],
          ],
        ) +
        `<p>${SRC_RUN}</p>` +
        `<p>Files fill fastest when traffic is highest. So the stalls come at the open, not in a quiet test.</p>`,
      "Second case: a new file at the open. Suppose the journal starts a new file every gigabyte, and the thread that appends creates it itself. In a quiet test, nobody notices. At the open the files fill ten times faster, and the stalls come when every microsecond counts. We ran our journal with a force after each hundred appends. In a new file, about two thousand appends in a million took more than ten microseconds, and the first force took several milliseconds. In a file that a helper had prepared, the first force was short. The slow appends were fewer, but sometimes still a thousand, because after each force the next write to the same page waits again. So the thread that writes the journal must never be the hot one, and the ring in front of it must hold what comes during its worst stall.",
    ),

    questionSlide({
      id: "jl24-process-died",
      heading: "The process died",
      stem: "A JVM appends to a mapped journal, never calls force, and is killed. The machine stays up. What is in the file when a new JVM reads it?",
      options: [
        "Nothing: no force was called",
        "Every append that had finished",
        "Only full pages of 4 KB",
        "All but the last batch before the kill",
      ],
      answer: 1,
      why: "The appends are in the kernel's memory, which does not die with the process. A new process reads them. Force matters when the machine itself goes down.",
      say: "A JVM appends to a mapped journal, never calls force, and is killed. The machine stays up. What is in the file when a new JVM reads it? Tap the answer you think is right.",
      teaches: heading("Rules", T.where),
    }),
    questionSlide({
      id: "jl24-too-slow",
      heading: "Too slow to be safe",
      stem: "A journal forces after every message and reaches 2,000 a second. It needs 50,000, and a power cut must not take a confirmed one. What helps?",
      options: [
        "No force at all",
        "Larger messages, with more fields",
        "A longer queue in front of the journal, with more memory",
        "One force for each batch, then confirm",
      ],
      answer: 3,
      why: "A force covers everything appended before it, so one can serve many messages. Confirm only after the force that covers the message. A queue only hides the wait, and with no force a power cut takes confirmed messages.",
      say: "A journal forces after every message, and reaches two thousand a second. It needs fifty thousand, and a power cut must not take a confirmed one. What helps? Tap the answer you think is right.",
      teaches: heading("Rules", T.force),
    }),
    questionSlide({
      id: "jl24-stall-in-a-copy",
      heading: "A stall in a copy",
      stem: "Appends take 30 ns, but now and then one takes 20 µs. It makes no garbage and no system call, and never forces. What fits best?",
      options: [
        "The first write to new memory of the file",
        "A collection of garbage, in the middle of the copy",
        "The checksum of a long message",
        "A lock inside the copy",
      ],
      answer: 0,
      why: "A mapped file gets its memory piece by piece, at the first write, and the thread waits for the kernel meanwhile. A helper that fills and forces the next file ahead of time takes most of that wait.",
      say: "Appends take thirty nanoseconds, but now and then one takes twenty microseconds. It makes no garbage and no system call, and never forces. What fits best? Tap the answer you think is right.",
      teaches: heading("Rules", T.touch),
    }),
    questionSlide({
      id: "jl24-bad-record",
      heading: "A bad record",
      stem: "After a power cut, record 900 fails its checksum. Records 901 to 950 look fine, and none of them was confirmed. What should the restart do?",
      options: [
        "Skip 900, and apply the rest",
        "Apply 900 as it is",
        "Stop after 899, and clear the rest",
        "Read 901 to 950 first, and then come back to 900",
      ],
      answer: 2,
      why: "The core takes an event only after the one before it. Without 900, the state after 901 would be wrong, and nobody would know. Stop at 899, keep a copy of the file, and get the rest from a standby or from the exchange.",
      say: "After a power cut, record nine hundred fails its checksum. Records nine hundred and one to nine hundred and fifty look fine, and none of them was confirmed. What should the restart do? Tap the answer you think is right.",
      teaches: heading("Rules", T.replay),
    }),
    questionSlide({
      id: "jl24-disk-is-full",
      heading: "The disk is full",
      stem: "The disk fills during the day, and the journal is a mapped file. Who should find out first?",
      options: [
        "The hot thread, by an exception",
        "The helper that prepares the next file",
        "The replay on the next morning",
        "The client, at the moment when an order is refused",
      ],
      answer: 1,
      why: "The helper fills the next file with ordinary writes, and a write call reports a full disk as an exception that it can catch, while there is still room in the present file. An append to a mapped file cannot report it: the thread gets an InternalError, or the JVM dies.",
      say: "The disk fills during the day, and the journal is a mapped file. Who should find out first? Tap the answer you think is right.",
      teaches: heading("Rules", T.full),
    }),
  ],
};

export default deck;
