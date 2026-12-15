import {
  code,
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
 * Session 11 of the course on Java for low-latency trading. Principle: most of the path is not
 * your code, and the kernel's network stack costs more than your logic unless you design around
 * it. Rules: multicast in and TCP out, the delay in batching, polling, going around the kernel,
 * and sequence numbers. Cases: a small-message delay, Aeron as a worked design, and a gap on the
 * feed. Every fact is in `java-low-latency/sources-11-13.md`. The Java is in
 * `java/lowlatency/network`.
 */

const GAP = "lowlatency/network/GapDetector.java";
const NODELAY = "lowlatency/network/NoDelay.java";

const src = (text: string): string => `<span class="small">${text}</span>`;

const deck: DeckSource = {
  id: "java-low-latency-11-network",
  version: 1,
  title: "The network edge",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 11. Most of the path is not your code: the kernel's network stack, multicast feeds and TCP orders, the delay in batching, polling, going around the kernel, and sequence numbers. Facts are from the sources named.",
      "Welcome to session eleven, on the network edge. So far we followed the engine. This session looks at the two ends of the path, where the packet comes in and the order goes out. We start with why the kernel matters, then five rules: multicast and TCP, batching, polling, going around the kernel, and sequence numbers. Then three cases, and five questions.",
    ),

    principle(
      "The kernel is on your path",
      `<p>A packet on a default socket:</p>` +
        steps([
          "The card writes the packet to memory and raises an interrupt.",
          "The kernel runs its network stack.",
          "It queues the packet on your socket.",
          "It wakes your sleeping thread.",
          "Your read copies the bytes out.",
        ]) +
        `<p>None of this is your logic. All of it is on the path.</p>`,
      "Start with a packet on a default socket. The card writes the packet to memory and raises an interrupt. The kernel runs its network stack and queues the packet on your socket. It wakes your thread, which was asleep, and your read copies the bytes out. None of those steps is your logic, and every one of them sits on the path from the wire to your decision. In the budget table of this course, the whole network in row is two microseconds. Remember that the budget numbers are made up.",
    ),
    principle(
      "Design around it",
      `<p>${hl("The kernel's stack costs more than your logic, unless you design around it.")}</p>` +
        `<p>Aeron's notes: “The wakeup cost by the scheduler for a thread blocked on IO can be greater than the RTT on a fast local network.”</p>` +
        `<p><b>Budget</b> (made up): network in 2 µs, encode and out 3 µs, of 20. Suppose a default socket costs 20 µs: 10 times the 2 µs row.</p>` +
        src("Aeron wiki, Design Principles"),
      "Here is the principle. Most of the path is not your code. The kernel's network stack can cost more than your logic, unless you design around it. Aeron's design notes say that the wakeup cost for a thread blocked on IO can be greater than the round trip time on a fast local network. In our table, which is made up, network in is two microseconds and encode and network out is three, of the twenty. The table assumes network cards that go around the kernel. Suppose a default socket costs twenty microseconds. That is ten times the network in row.",
    ),

    rule(
      "Multicast in, TCP out",
      table(
        1,
        "Two flows, two transports.",
        ["Flow", "Carried by"],
        [
          ["Market data in", "UDP multicast"],
          ["Orders out", "TCP"],
        ],
      ) +
        `<p><b>Multicast</b>: “each outbound packet is transmitted only once regardless of the number of listeners”. UDP gives no resend.</p>` +
        `<p><b>TCP</b>: ordered and reliable. Nasdaq's SoupBinTCP is “built on top of TCP/IP sockets”.</p>` +
        src("Nasdaq: MoldUDP64, SoupBinTCP"),
      "The first rule is about transports. Market data comes in by UDP multicast, and orders go out by TCP. Multicast sends each packet once, whatever the number of listeners, as Nasdaq's MoldUDP64 says. The price is that UDP gives no resend, so the feed carries its own numbers. An order needs more: ordered, reliable delivery. Nasdaq's OUCH typically runs on SoupBinTCP, which is built on top of TCP sockets. Even so, TCP is reliable only while the connection lives: OUCH calls the client's messages inherently non-guaranteed, even over TCP, so every order is built to be sent again safely.",
    ),
    rule(
      "Batching adds delay",
      `<p><b>Nagle</b> (RFC 896, RFC 1122): while earlier data is unacknowledged, hold new short segments.</p>` +
        `<p><b>Delayed ACK</b>: the receiver may wait before it acknowledges. RFC 1122: under 0.5 seconds.</p>` +
        `<p>So a small write can wait for a late acknowledgement.</p>` +
        `<p><b>Smart batching</b>: send at once, and batch only what queued meanwhile. Our guidance: never wait to fill a batch.</p>` +
        src("RFC 896, RFC 1122, Martin Thompson"),
      "Batching saves packets, and it adds delay. Nagle's rule, from RFC 896 and in the form RFC 1122 gives it, coalesces short segments: while earlier data is unacknowledged, new small writes are held back. The receiver, for its part, may delay its acknowledgement; RFC 1122 says by less than half a second. Put the two together and a small write can wait for a late acknowledgement. The alternative is smart batching, from Martin Thompson: send at once, and batch only what queued up while the last send was running. Our guidance: never wait to fill a batch.",
    ),
    rule(
      "Poll, do not wait",
      `<p>A blocked thread sleeps until the kernel wakes it. A polling thread asks again and again: is there data?</p>` +
        `<p>DPDK's guide: most samples use “a polling mode for performance”; interrupts are “useful for saving power”.</p>` +
        `<p><b>Cost</b>: a core that is always busy. Session 8 covers the waiting choices.</p>` +
        src("DPDK Programmer's Guide"),
      "Second, poll instead of waiting. A thread that blocks on a socket sleeps until the kernel wakes it, and the wake-up has a cost. A polling thread asks again and again whether there is data, and carries on if there is none. DPDK's guide says most of its samples use a polling mode for performance, and that the interrupt driven model is useful for saving power. Aeron works the same way: the application decides when to poll, and its guide recommends a busy spin and a core dedicated to reception. The cost is a core that is always busy.",
    ),
    rule(
      "Around the kernel",
      `<p>A <b>kernel bypass</b> stack runs in user space and drives the card itself. Aeron's notes name one, Open Onload.</p>` +
        `<p><b>You may give up</b> the kernel's service for that card. DPDK: most devices must be “unbound from the kernel driver it uses”; a bifurcated driver keeps it.</p>` +
        `<p>Our guidance: plan your own capture, counters and failure handling first.</p>` +
        src("Aeron wiki, Design Principles; DPDK Linux guide"),
      "Third, go around the kernel. A kernel bypass stack runs in user space and drives the network card itself, so the path through the kernel's stack is gone. Aeron's notes name a user space network stack such as Open Onload, and its README lists kernel bypass with DPDK among its proprietary enhancements. The price is what you may give up. The DPDK guide says most devices must be unbound from the kernel driver they use, so the kernel no longer serves that card. Some, with what DPDK calls a bifurcated driver, co-exist with the kernel driver. Our guidance: plan your own packet capture, counters and failure handling before you move.",
    ),
    rule(
      "Numbers and gaps",
      `<p>UDP drops packets, so every message has a number. A result over zero is a gap: ask for them.</p>` +
        code(javaSnippet(GAP, "gap")),
      "Fourth, sequence numbers. UDP drops packets, so every message carries a number, and the receiver keeps the next number it expects. This code takes the number of a packet's first message and how many messages the packet holds. If the first number is past the one expected, the difference is the count of messages missing. A heartbeat is just a packet with no messages, so it shows loss even when the feed is quiet. When the result is over zero, our guidance is to stop trusting that book and ask for the missing range.",
    ),

    example(
      "A small-message delay",
      `<p>Suppose a small write waits 40 ms for a late acknowledgement: 2,000 times the whole 20 µs budget.</p>` +
        code(javaSnippet(NODELAY, "nodelay")),
      "Case one: a small message that waits. An order goes out as two small writes, a header and then a body. The first goes at once. The second is held by Nagle's rule until the first is acknowledged, and the receiver delays that acknowledgement. Suppose the wait is forty milliseconds. That is forty thousand microseconds, two thousand times the whole budget. The fix is the no-delay option. The Java documentation says its default is false and that it may be enabled at any time. Here it is set on a channel that is not yet connected.",
    ),
    example(
      "Aeron: reliable messages over UDP",
      `<p>Aeron: “Efficient reliable UDP unicast, UDP multicast, and IPC message transport.”</p>` +
        table(
          2,
          "Three parts of its design.",
          ["Part", "Job"],
          [
            [
              "Media driver",
              "owns the network; “a separate process”, or embedded",
            ],
            ["Client library", "in your process, over shared memory"],
            ["Loss", "receiver sends a NAK; sender resends if it can"],
          ],
        ) +
        `<p>Its notes: garbage free, smart batching, single writer.</p>` +
        src("Aeron README and wiki"),
      "Case two: Aeron, a worked design. Its README describes efficient reliable UDP unicast, UDP multicast, and IPC message transport. A media driver owns the network. The wiki calls it a separate process; the Java guide shows it can also run embedded in your process. Your client library talks to it through shared memory. Recovery is negative acknowledgement based: a receiver that notices missing data sends a NAK, and the sender sends the data again, immediately if possible. Aeron's design principles read like this course: garbage free, smart batching, non-blocking IO, the single writer.",
    ),
    example(
      "A gap on the feed",
      `<p>Nasdaq's MoldUDP64: a packet gives “the sequence number of the first message in the packet”. A heartbeat repeats the next number “so receivers can sense packet loss even during times of low traffic”.</p>` +
        `<p>Suppose 100,000 messages a second and 1 lost in 1,000,000: a gap every 10 seconds. A resend taking 200 µs is 10 times the whole budget.</p>` +
        src("Nasdaq, MoldUDP64 specification"),
      "Case three: a gap on the feed. Nasdaq's MoldUDP64 is a feed protocol on UDP multicast. The header of each packet gives the sequence number of the first message in the packet. A heartbeat repeats the next number, so receivers can sense packet loss even during times of low traffic. A receiver that detects a gap sends a request, and the answer comes back by unicast. Now numbers, which are made up. Suppose a hundred thousand messages a second, and one lost in a million: a gap every ten seconds. A resend that takes two hundred microseconds is ten times the whole budget.",
    ),

    questionSlide({
      id: "jl11-fifty-firms",
      heading: "Fifty firms, one feed",
      stem: "Fifty firms want the same tick feed, with the least load on your sender. Which transport?",
      options: [
        "One TCP link per firm",
        "One UDP link per firm",
        "UDP multicast",
        "A shared log file",
      ],
      answer: 2,
      why: "Multicast sends each packet once, whatever the number of listeners. TCP and plain UDP need one stream per firm. The price is that UDP gives no resend, so the feed needs sequence numbers.",
      say: "Fifty firms want the same tick feed, with the least load on your sender. Which transport? Tap the answer you think is right.",
      teaches: heading("Rules", "Multicast in, TCP out"),
    }),
    questionSlide({
      id: "jl11-held-write",
      heading: "The held write",
      stem: "On an idle link, a small second write waits tens of milliseconds. What holds it?",
      options: [
        "Packet loss on the wire",
        "A full kernel send buffer",
        "The garbage collector",
        "Nagle's wait for an ack",
      ],
      answer: 3,
      why: "Nagle holds a small write while earlier data is unacknowledged, and the receiver may delay its acknowledgement. The link is idle, so the buffer is not full. Turn Nagle off, or send each message in one write.",
      say: "On an idle link, a small second write waits tens of milliseconds. What holds it? Tap the answer you think is right.",
      teaches: heading("Rules", "Batching adds delay"),
    }),
    questionSlide({
      id: "jl11-wakeup-cost",
      heading: "The wake-up",
      stem: "The wake-up of a blocked reader costs more than the 2 µs network row. What do you change?",
      options: [
        "Poll on a dedicated core",
        "Add a read timeout",
        "Add more reader threads",
        "Lower the thread's priority",
      ],
      answer: 0,
      why: "A blocked thread pays for the kernel's wake-up. A polling thread is already running when the data arrives. The price is a core that is always busy. A timeout, more threads or a lower priority do not remove the wake-up.",
      say: "The wake-up of a blocked reader costs more than the 2 microsecond network row. What do you change? Tap the answer you think is right.",
      teaches: heading("Rules", "Poll, do not wait"),
    }),
    questionSlide({
      id: "jl11-quiet-feed",
      heading: "A quiet feed",
      stem: "The last message seen was 7,005. A heartbeat says the next number is 7,009. What do you do?",
      options: [
        "Ignore it: no data",
        "Ask for 7,006 to 7,008",
        "Ask for 7,009 onward",
        "Wait: UDP delivers late",
      ],
      answer: 1,
      why: "The next message should have been 7,006. The sender's next number is 7,009, so 7,006, 7,007 and 7,008 never arrived. Ask for exactly those, and do not trust the book until they are back.",
      say: "The last message seen was 7,005. A heartbeat says the next number is 7,009. What do you do? Tap the answer you think is right.",
      teaches: heading("Rules", "Numbers and gaps"),
    }),
    questionSlide({
      id: "jl11-aeron-loss",
      heading: "Aeron loses a message",
      stem: "An Aeron receiver misses message 12 of a unicast stream. Who acts first?",
      options: [
        "The sender, after a timeout",
        "The client library",
        "The receiver, with a NAK",
        "Nobody: UDP drops it",
      ],
      answer: 2,
      why: "Aeron's recovery is negative acknowledgement based. The receiver tells the sender what is missing with a NAK, and the sender sends the data again, immediately if possible.",
      say: "An Aeron receiver misses message 12 of a unicast stream. Who acts first? Tap the answer you think is right.",
      teaches: heading("Cases", "Aeron: reliable messages over UDP"),
    }),
  ],
};

export default deck;
