import {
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
  principle,
  rule,
} from "./trading-controls/common";

/**
 * Session 6 of the trading controls course: the kill switch. Principle: when in doubt, stop, and
 * stopping must itself be safe, fast and practised. Rules: levels, what a kill does, closing the
 * position as a separate decision, cancel on disconnect, who pulls it and who restarts, and
 * testing it. Cases: the bad morning with a kill that leaves open orders working, and Mizuho
 * Securities, December 2005, the cancel that the exchange did not process. Every fact is in
 * `trading-controls/sources-04-06.md`.
 */

const SOURCE_TSE = `<span class="small">TSE statement, 12 Dec 2005 (English, unofficial); AFP, 9 Dec 2005</span>`;

const deck: DeckSource = {
  id: "trading-controls-06-kill-switch",
  version: 1,
  title: "The kill switch",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 6 of 13. When in doubt, stop: the levels of a kill switch, what a kill does and does not do, cancel on disconnect, and Mizuho Securities in 2005, when the cancel did not work. Incident facts are from the sources named.",
      "Welcome to session six of thirteen, on the kill switch. The earlier sessions limited orders, totals and rates. This one is the control for the fault nobody predicted. First the principle, then the rules for building a stop that works, then two cases: the bad morning, and Mizuho Securities in 2005. Five questions close the session.",
    ),

    principle(
      "Stop first, ask later",
      `<p>Every limit so far fires on a rule set in advance. When harm gets past them, you need one control that works on anything.</p>` +
        env(
          "example",
          "Suppose no other control has fired. It is 9:30:05 on the bad morning, and ACME, a made-up stock, is being bought at 1 million dollars a second. You do not know why.",
          { number: 1 },
        ) +
        `<p>A kill switch needs no diagnosis. Stop first, ask why after.</p>`,
      "Every limit so far fires on a rule set in advance. When harm gets past them, you need one control that works on anything. Suppose it is 9:30:05 on the bad morning and no other control has fired. ACME is a made-up stock, and the desk is buying it at about a million dollars a second. You do not know why the engine is buying. You only know it is wrong. A kill switch needs no diagnosis. You stop first, and ask why afterwards. That is the whole idea, and it is why this control exists.",
    ),
    principle(
      "A stop is a function",
      `<p>${hl("When in doubt, stop. And make stopping safe, fast and practised.")}</p>` +
        `<p>Stopping is code too. It can be slow, touch the wrong thing, or fail on the day.</p>` +
        `<p>A stop nobody has practised is a hope, not a control.</p>`,
      "So the principle has two halves. When in doubt, stop. And make stopping safe, fast and practised. Stopping is code, like any other. It can be slow. It can touch the wrong thing, and stop the desk next door. It can fail on the day it is needed. Safe means it does only what it should. Fast means seconds, not minutes. Practised means somebody has done it, under pressure, before. A stop nobody has practised is a hope, not a control.",
    ),

    rule(
      "Levels",
      table(
        1,
        "Pull the smallest level that holds the fault.",
        ["Level", "Stops"],
        [
          ["Strategy", "one program's orders"],
          ["Trader", "everything one person runs"],
          ["Desk", "one team's orders"],
          ["Firm", "all trading"],
        ],
      ) +
        `<p>Our guidance: pull the smallest level that surely holds the fault. If you cannot tell, go up a level. A bigger kill costs more lost trading.</p>`,
      "The first rule: a kill switch has levels. You can stop one strategy, one trader, the whole desk, or the whole firm. Our guidance is to pull the smallest level that surely holds the fault, because a bigger kill costs more lost trading. If you cannot tell where the fault is, go up a level. On the bad morning the new release is on the algo engine, so the fault may be in every strategy that runs on that engine. Stop all of them, and leave the other desks trading.",
    ),
    rule(
      "What a kill does",
      `<p>A kill does two things, in this order:</p>` +
        steps(["block new orders, at the gateway", "cancel every open order"]) +
        `<p>Then check, from the exchange's replies, that the cancels worked.</p>` +
        `<p>Block first, so nothing new leaves. Cancel second, because an open order can still fill.</p>`,
      "The second rule: what a kill actually does. It does two things, in order. First it blocks new orders, at the gateway, so that nothing new leaves. Then it cancels every open order, because an open order can still fill after the block. Then you check, from the exchange's replies, that the cancels worked. A kill that does only the first step is half a kill, and the case later in this session shows what that costs.",
    ),
    rule(
      "Closing is a separate decision",
      `<p>A kill stops the harm growing. It does not undo what is held.</p>` +
        env(
          "example",
          "Suppose the kill leaves the desk long 80,000 ACME shares: 4 million dollars. Sold in 500-share orders at the normal 2 a second, that takes 80 seconds.",
          { number: 2 },
        ) +
        `<p>Sell now, sell slowly, or hold? Our guidance: a person decides. A system that may still be faulty should not.</p>`,
      "The third rule: closing the position is a separate decision. A kill stops the harm growing. It does not undo what you already hold. Suppose the kill leaves the desk long 80,000 ACME shares, 4 million dollars. Sold in 500 share orders at the normal two orders a second, that takes 80 seconds. Should you sell now, sell slowly, or hold? Our guidance: a person decides that. A system that may still be faulty should not decide that for itself.",
    ),
    rule(
      "Cancel on disconnect",
      `<p>On most markets you can set your session so that the exchange cancels your open orders if the session drops.</p>` +
        `<p><b>It covers</b>: your system is dead or cut off.</p>` +
        `<p><b>It does not cover</b>: your system is alive and wrong.</p>` +
        `<p>The cost: a short network glitch cancels good orders. Our guidance: use it, and treat closing the session as a blunt kill that does not need the faulty engine.</p>`,
      "The fourth rule: cancel on disconnect. On most markets you can set up your session with the exchange so that it cancels all your open orders if the session drops. It covers the case where your system is dead or cut off. It does not cover the case where your system is alive and wrong. The cost is that a short network glitch cancels good orders. Our guidance: use it, and remember that closing the session on purpose is a blunt kill that does not depend on the faulty engine.",
    ),
    rule(
      "Who pulls it, who restarts",
      `<p>Our guidance:</p>` +
        `<p><b>Pull</b>: anyone on the desk, with no approval. Delay costs money.</p>` +
        `<p><b>Restart</b>: a named person, once the cause is known. Never automatic.</p>` +
        `<p>Stopping is easy on purpose. Starting is hard on purpose.</p>`,
      "The fifth rule: who may pull it, and how you start again. Our guidance: anyone on the desk may pull it, with no approval, because stopping needs no permission and delay costs money. Restarting is the opposite. Only a named person restarts, once the cause is known, and never automatically. Stopping is easy on purpose, and starting is hard on purpose. A false pull costs some minutes of trading. A late pull can cost millions.",
    ),
    rule(
      "Test it like any function",
      `<p>A kill that has never run is a guess. Test it:</p>` +
        steps([
          "under load, as on a bad morning",
          "at each level",
          "with a clock: pull to last cancel",
          "the restart, too",
        ]) +
        `<p>Our guidance: run it on a schedule, and after every release.</p>`,
      "The last rule: test the kill like any other function. A kill that has never run is a guess. Test it under load, as on a bad morning, because a quiet test proves little. Test each level. Put a clock on it: how long from the pull to the last cancel? And test the restart too. Our guidance: run it on a schedule, in a test market if the venue has one, and again after every release, because a release can break the stop as easily as the trading.",
    ),

    example(
      "The bad morning: half a kill",
      `<p>Suppose no other control fires. At 9:30:05 someone pulls a kill that blocks new orders but cancels none. 200 orders have gone. Suppose sellers have thinned out, so 40 still wait at the exchange.</p>` +
        table(
          2,
          "Where each kill ends.",
          ["", "Shares", "Dollars"],
          [
            ["Filled at 9:30:05", "80,000", "4 million"],
            ["Block only", "100,000", "5 million"],
            ["Block and cancel", "80,000", "4 million"],
          ],
        ) +
        `<p>The 40 open orders still fill: 20,000 shares, 1 million dollars.</p>`,
      "Now the bad morning, with half a kill. Suppose no other control fires, and at 9:30:05 someone pulls a switch that blocks new orders but does not cancel open ones. By then 200 orders have been sent. Suppose sellers have thinned out, so 40 of them still wait at the exchange, and 160 have filled: 80,000 shares, 4 million dollars. Blocking stops order 201, but the 40 open orders can still fill. Half a kill ends with 100,000 shares. A full kill ends with 80,000, a million dollars less. On a normal day, a kill costs nothing until it is pulled.",
    ),
    example(
      "Mizuho Securities, 2005: the cancel",
      `<p>On 8 December 2005 the Tokyo Stock Exchange (TSE) said Mizuho “made several attempts to cancel the order”. The cancels “were made while executions were being processed”, and “the target order was not canceled”.</p>` +
        `<p>The cause, it said: “a TSE system irregularity”.</p>` +
        `<p>Mizuho's president told reporters the loss would be “at least” 27 billion yen.</p>` +
        `<p><b>The lesson</b>: a cancel sent is not a cancel done. Check the reply.</p>${SOURCE_TSE}`,
      "Our precedent is Mizuho Securities, in December 2005. Session two told how the order went wrong. This is the cancel. The Tokyo Stock Exchange's own statement says that Mizuho made several attempts to cancel, but the cancels were made while executions were being processed, and the target order was not canceled. The exchange said a cancel was not accepted because of a system irregularity of its own. Mizuho's president told reporters the loss would be at least 27 billion yen. A cancel sent is not a cancel done: check the replies.",
    ),

    questionSlide({
      id: "tc6-which-level",
      heading: "Which level?",
      stem: "Logs show clearly that only strategy 3, of the desk's five, sends the runaway orders. The strategies share no code. By our guidance, what do you pull?",
      options: [
        "The whole firm",
        "Strategy 3 only",
        "The whole desk",
        "Nothing: wait and watch",
      ],
      answer: 1,
      why: "Pull the smallest level that surely holds the fault. Here the logs and the lack of shared code show where it is, so a bigger kill would only cost the other four strategies their trading.",
      say: "Logs show clearly that only strategy 3, of the desk's five, sends the runaway orders. The strategies share no code. By our guidance, what do you pull? Tap the answer you think is right.",
      teaches: heading("Rules", "Levels"),
    }),
    questionSlide({
      id: "tc6-open-orders",
      heading: "Thirty open orders",
      stem: "A kill blocks new orders but cancels nothing. Thirty orders are open at the exchange. What happens to them?",
      options: [
        "The gateway cancels them",
        "The exchange rejects them",
        "They are frozen until the restart",
        "They stay open and can fill",
      ],
      answer: 3,
      why: "Blocking new orders does nothing to orders already at the exchange. Only a cancel removes them, which is why a kill blocks first and cancels second.",
      say: "A kill blocks new orders but cancels nothing. Thirty orders are open at the exchange. What happens to them? Tap the answer you think is right.",
      teaches: heading("Rules", "What a kill does"),
    }),
    questionSlide({
      id: "tc6-the-position",
      heading: "Eighty thousand shares",
      stem: "After a kill, the desk is long 80,000 shares. By our guidance, what should the kill switch do about them?",
      options: [
        "Sell them all at the market",
        "Sell them in slices, by itself",
        "Nothing: a person decides",
        "Hold them and restart",
      ],
      answer: 2,
      why: "Closing the position is a separate decision. A kill stops the harm growing; by our guidance, whether to sell now, sell slowly or hold is for a person, not for a system that may still be faulty.",
      say: "After a kill, the desk is long 80,000 shares. By our guidance, what should the kill switch do about them? Tap the answer you think is right.",
      teaches: heading("Rules", "Closing is a separate decision"),
    }),
    questionSlide({
      id: "tc6-power-cut",
      heading: "The power cut",
      stem: "At 10:00 the server that holds a firm's session with the exchange loses power, with 100 orders open. The session has cancel on disconnect turned on. What happens to the open orders?",
      options: [
        "The exchange cancels all 100 of them",
        "They stay open until the server restarts",
        "The exchange fills them at once",
        "They stay open until the end of the day",
      ],
      answer: 0,
      why: "Cancel on disconnect makes the exchange cancel the session's open orders when it sees the session drop. It covers a dead system. It does not help when the system is alive and wrong.",
      say: "At 10:00 the server that holds a firm's session with the exchange loses power, with 100 orders open. The session has cancel on disconnect turned on. What happens to the open orders? Tap the answer you think is right.",
      teaches: heading("Rules", "Cancel on disconnect"),
    }),
    questionSlide({
      id: "tc6-cancel-failed",
      heading: "The cancel failed",
      stem: "Mizuho's cancels were sent while executions were being processed, and the exchange did not accept them. What does that show about a kill switch?",
      options: [
        "Never rely on cancels in a kill switch",
        "A cancel that was sent has worked",
        "Confirm each cancel from the replies",
        "Only the exchange was to blame",
      ],
      answer: 2,
      why: "Mizuho sent cancels, and the order was not cancelled, because the exchange's system did not process them. A kill must check from the exchange's replies that each cancel worked. The exchange also said the direct cause of the price volatility was Mizuho's erroneous order.",
      say: "Mizuho's cancels were sent while executions were being processed, and the exchange did not accept them. What does that show about a kill switch? Tap the answer you think is right.",
      teaches: heading("Cases", "Mizuho Securities, 2005: the cancel"),
    }),
  ],
};

export default deck;
