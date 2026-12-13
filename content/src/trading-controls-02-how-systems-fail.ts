import {
  env,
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
  principle,
  rule,
} from "./trading-controls/common";

/**
 * Session 2 of the Trading system controls course: how trading systems fail. Principle: the
 * failures repeat, so learn the few shapes and ask of any design which of them it can do. Rules:
 * the wrong order, the runaway loop, the duplicate, wrong or stale data, the bad release or
 * setting, and a map from shape to control. Cases, one slide each: Mizuho Securities in 2005,
 * Samsung Securities in 2018, and the bad morning. Every fact is in
 * `trading-controls/sources-01-03.md`.
 */

const SOURCE_MZ = `<span class="small">Japan's FSA, 9 Dec 2005; AP and AFP reports, 9 Dec 2005</span>`;
const SOURCE_SS = `<span class="small">Korea Herald and JoongAng Daily, April 2018; FSC, 29 May 2018</span>`;

const deck: DeckSource = {
  id: "trading-controls-02-how-systems-fail",
  version: 1,
  title: "How trading systems fail",
  track: TRACK,
  engine: ENGINE,
  voice: VOICE,
  slides: [
    titleSlide(
      "Session 2 of 13. The few shapes in which trading systems fail: the wrong order, the runaway loop, the duplicate, wrong or stale data, and the bad release. Two real cases: Mizuho Securities and Samsung Securities. Incident facts are from the sources named.",
      "Welcome to session two of thirteen, on how trading systems fail. Failures repeat, so today we learn the few shapes they take. First the principle, then the rules: five shapes, and a map from each shape to the sessions of this course that deal with it. Then three cases: Mizuho in 2005, Samsung Securities in 2018, and our bad morning. Five questions close the session.",
    ),

    principle(
      "The same few failures",
      `<p>Trading systems differ. Their failures repeat. A machine does exactly what it is told, so what goes wrong is what it was told: a wrong value, a wrong count, a wrong moment, a wrong input, or a wrong change.</p>` +
        `<p class="small">A list of ours: five shapes cover most trading failures.</p>`,
      "Here is why this session exists. Trading systems differ a great deal, but the ways they fail repeat. A machine does exactly what it is told, so what goes wrong is what it was told. A wrong value in an order. A wrong count, too many orders. A wrong moment, the same order twice. A wrong input, such as an old price. Or a wrong change, a release or a setting. That gives us a short list, and our list has five shapes. Learn the shapes, and a new system holds fewer surprises.",
    ),
    principle(
      "Ask which shapes it can do",
      env(
        "theorem",
        "Learn the few shapes of failure. Then ask of any design: which of them can it do, and what stops each?",
        { label: "Principle" },
      ) + `<p class="small">The principle of this course.</p>`,
      "So the principle is a question you can carry to any design. Learn the few shapes of failure. Then, of any trading system, ask two things. Which of these shapes can it do? And what stops each one? If the honest answer to the second question is nothing, or a person watching a screen, you have found the work. The next five slides give the shapes. After that comes a map from each shape to the sessions of this course that deal with it.",
    ),

    rule(
      "The wrong order",
      `<p>Suppose a trader means: buy 500 ACME at $50.00. ACME is a made-up stock.</p>` +
        `<p><b>Price</b>: $5.00, not $50.00</p>` +
        `<p><b>Size</b>: 5,000, not 500</p>` +
        `<p><b>Side</b>: sell, not buy</p>` +
        `<p><b>Symbol</b>: a different stock</p>` +
        `<p><b>Unit</b>: 500 dollars, not 500 shares</p>` +
        `<p class="small">Each order is valid. It is wrong only against what was meant.</p>`,
      "The first shape is the wrong order. Suppose a trader means to buy five hundred ACME at fifty dollars. ACME is a made-up stock. An order has five fields that can be wrong. The price: five dollars, not fifty, a slipped decimal. The size: five thousand shares, not five hundred. The side: sell, not buy. The symbol: a different stock. Or the unit: five hundred dollars, in place of five hundred shares. Notice that the system sees a valid order every time. It is wrong only against what the trader meant, and the system does not know that.",
    ),
    rule(
      "The runaway loop",
      `<p>It keeps sending, and does not stop when its orders fill.</p>` +
        env(
          "example",
          "Suppose a strategy should buy 5,000 ACME in all: ten orders of 500. A bug skips the check of fills. It sends orders of 500 for ever.",
        ) +
        `<p class="small">Every order is the size meant. The count is wrong.</p>`,
      "The second shape is the runaway loop. The system keeps sending, and does not stop when its orders fill. Suppose a strategy should buy five thousand ACME in all, as ten orders of five hundred. A bug skips the check of fills, so it sends orders of five hundred for ever. Look at what is and is not wrong. Every order is exactly the size the strategy meant. No single order breaks a rule. The count is wrong, and a check that reads one order at a time will never see it.",
    ),
    rule(
      "The duplicate",
      `<p>The same order goes out twice, or more. Neither copy is wrong alone.</p>` +
        env(
          "example",
          "Suppose the link drops just after an order to buy 500 ACME. The system cannot tell if it arrived, so it resends. The first had arrived: now 1,000 are bought.",
        ) +
        `<p class="small">Silence is not a no.</p>`,
      "The third shape is the duplicate. The same order goes out twice, or more, and neither copy is wrong on its own. Suppose the link drops just after an order to buy five hundred ACME. The system cannot tell whether the order arrived, so it sends it again. But the first copy had arrived. Now one thousand shares are bought, not five hundred. The trap is the silence. When no answer comes back, that is not the same as an answer of no.",
    ),
    rule(
      "Wrong or stale data",
      `<p>A number that is wrong, or was right a minute ago. The system acts on it as true.</p>` +
        env(
          "example",
          "Suppose ACME's price feed freezes at $50.00 at 9:31, while ACME falls. The algo's bid rests at $49.90, and sellers fill it. By 9:40 ACME trades at $45.00: the algo holds shares bought at $49.90, now worth $45.00.",
        ) +
        `<p class="small">Nothing in the algo is broken. Its input is.</p>`,
      "The fourth shape is wrong or stale data. The system acts on a number that is wrong, or that was right a minute ago. Suppose ACME's price feed freezes at fifty dollars at nine thirty-one, while ACME falls. The algo still believes fifty, so its bid, an offer to buy, rests at forty-nine ninety, and sellers fill it. By nine forty, ACME trades at forty-five dollars, and the algo holds shares it paid forty-nine ninety for, now worth forty-five. Nothing in the algo is broken. Its input is.",
    ),
    rule(
      "The bad release or setting",
      `<p>A change goes live: new code, or a new setting. The change is the failure.</p>` +
        env(
          "example",
          "Suppose a release changes the order size setting from 500 to 5,000. Every order is ten times bigger, and each is valid.",
        ) +
        `<p class="small">It can look like any other shape. Ask what changed.</p>`,
      "The fifth shape is the bad release or setting. A change goes live, new code or a new setting, and the change itself is the failure. Suppose a release changes the order size setting from five hundred shares to five thousand. Every order is now ten times bigger, and every order is valid. This shape can look like any other: a wrong order, a runaway loop, a duplicate. So when you study a failure, ask what changed. Our bad morning began exactly this way, with a release before the open.",
    ),
    rule(
      "From shape to control",
      table(
        1,
        "Our map of this course.",
        ["Shape", "Dealt with by"],
        [
          ["Wrong order", "checks on each order"],
          ["Runaway loop", "limits on the sum, and on speed"],
          ["Duplicate", "knowing your own state"],
          ["Wrong or stale data", "trusting the inputs"],
          ["Bad release", "care with change"],
        ],
      ) +
        `<p>Failures often mix two shapes: a bad release that shows as a runaway loop.</p>`,
      "Here is the map. It is our map, not an industry standard. A wrong order is met by checks on each order, in session three. A runaway loop is met by limits on the total and on the speed, in sessions four and five. The duplicate is met by knowing your own state, in session seven. Wrong or stale data is met by trusting the inputs, in session eight. And a bad release is met by care with change, in session nine. Failures often mix two shapes, such as a bad release that shows as a runaway loop. So name the cause, and name the symptom.",
    ),

    example(
      "Mizuho Securities, 2005",
      `<p><b>December 2005</b>. A Mizuho Securities trader meant to sell 1 share of J-Com at 610,000 yen. The order sent was 610,000 shares at 1 yen.</p>` +
        `<p>Japan's financial services minister: “the selling price and the number of shares were transposed.”</p>` +
        `<p>Our arithmetic: 610,000 × 1 yen and 1 × 610,000 yen are the same total.</p>` +
        SOURCE_MZ,
      "First case: Mizuho Securities, December 2005, on the Tokyo Stock Exchange. A trader meant to sell one share of J-Com, a newly listed company, at six hundred ten thousand yen. The order that went in was six hundred ten thousand shares at one yen. Japan's financial services minister said the selling price and the number of shares were transposed. By his count, J-Com had about fourteen thousand five hundred shares, so the order was more than forty times that. And both orders are worth six hundred ten thousand yen. The shape is the wrong order, and a check on total value would have seen nothing.",
    ),
    example(
      "Samsung Securities, 2018",
      `<p><b>April 2018</b>. Samsung Securities meant to pay staff shareholders a dividend of 1,000 won on each share. The order paid 1,000 <em>shares</em> on each share held: 2.8 billion shares, worth 112.6 trillion won, 33 times the firm's market value.</p>` +
        `<p>Afterwards the regulator required cash and stock dividends to run in “two separate systems”.</p>` +
        `<p class="small">Our reading: a wrong order, in the unit field.</p>` +
        SOURCE_SS,
      "Second case: Samsung Securities, April 2018. The firm meant to pay its staff shareholders a cash dividend of one thousand won on each share they held. Instead the order paid one thousand shares on each share held. That came to two point eight billion shares, as the Korea Herald reported, worth about one hundred twelve trillion won, thirty-three times the firm's market value. One word made the difference: shares, in place of won. Afterwards the regulator required cash dividends and stock dividends to run in two separate systems. Our reading: the same shape as Mizuho, a wrong order, this time in the unit field.",
    ),
    example(
      "The bad morning: a runaway loop",
      `<p>Every order is 500 shares, the size the algo should send. Nothing about one order is wrong.</p>` +
        `<p>The count is wrong: 40 a second, against a normal 2. It does not stop when they fill.</p>` +
        `<p>In one minute: 2,400 orders, 1,200,000 shares, about $60 million.</p>` +
        `<p class="small">The cause was a release, a second shape. Name the cause and the symptom.</p>`,
      "Third case: our bad morning, as a runaway loop. Every order is five hundred shares, exactly the size the algo should send. Nothing about one order is wrong. The count is wrong: forty orders a second, against a normal two, and it does not stop when they fill. In one minute that is twenty-four hundred orders and one million two hundred thousand shares, about sixty million dollars. The cause was a release before the open, which is a second shape. Name the cause, a bad release, and name the symptom, a runaway loop.",
    ),

    questionSlide({
      id: "tc2-which-field",
      heading: "Which field?",
      stem: "A trader means to buy 500 ACME at $50.00. The order sent says sell 500 ACME at $50.00. Which field is wrong?",
      options: ["Price", "Size", "Side", "Symbol"],
      answer: 2,
      why: "The side: sell, not buy. Price, size and symbol match what was meant. The system sees a valid order; it is wrong only against what the trader meant.",
      say: "A trader means to buy five hundred ACME at fifty dollars. The order sent says sell five hundred ACME at fifty dollars. Which field is wrong? Tap the answer you think is right.",
      teaches: heading("Rules", "The wrong order"),
    }),
    questionSlide({
      id: "tc2-link-drop",
      heading: "The silent link",
      stem: "A link drops just after an order for 500 ACME. The system resends it, but the first copy had arrived. Which shape is this?",
      options: [
        "The runaway loop",
        "A duplicate",
        "A wrong order",
        "Stale data",
      ],
      answer: 1,
      why: "One order went out twice, and neither copy is wrong alone: a duplicate. A runaway loop keeps sending new orders and does not stop when they fill.",
      say: "A link drops just after an order for five hundred ACME. The system resends it, but the first copy had arrived. Which shape is this? Tap the answer you think is right.",
      teaches: heading("Rules", "The duplicate"),
    }),
    questionSlide({
      id: "tc2-frozen-feed",
      heading: "The frozen feed",
      stem: "ACME's feed froze at $50.00 at 9:31. At 9:40 ACME trades at $45.00, and an algo still prices off $50.00. Which shape names the cause?",
      options: [
        "Wrong or stale data",
        "The wrong order, in price",
        "A bad release of the algo",
        "A duplicate of the old price",
      ],
      answer: 0,
      why: "The algo is not broken; its input is old. The orders it sends are wrong because the data is: wrong or stale data names the cause.",
      say: "ACME's feed froze at fifty dollars at nine thirty-one. At nine forty ACME trades at forty-five dollars, and an algo still prices off fifty. Which shape names the cause? Tap the answer you think is right.",
      teaches: heading("Rules", "Wrong or stale data"),
    }),
    questionSlide({
      id: "tc2-mizuho-total",
      heading: "The same total",
      stem: "Mizuho's trader meant 1 share at 610,000 yen but sent 610,000 shares at 1 yen. What does price times quantity give for the order sent?",
      options: [
        "1 yen, almost nothing",
        "610,000 times too high",
        "41 times too high",
        "The same as meant",
      ],
      answer: 3,
      why: "610,000 shares at 1 yen is 610,000 yen, and 1 share at 610,000 yen is 610,000 yen too. A swap keeps the total, so a check on total value sees nothing wrong.",
      say: "Mizuho's trader meant one share at six hundred ten thousand yen, but sent six hundred ten thousand shares at one yen. What does price times quantity give for the order sent? Tap the answer you think is right.",
      teaches: heading("Cases", "Mizuho Securities, 2005"),
    }),
    questionSlide({
      id: "tc2-count-wrong",
      heading: "Why is it wrong?",
      stem: "In the bad morning every order is 500 shares, the size the algo should send. Which shape is it?",
      options: [
        "The wrong order: the size",
        "The duplicate: one order resent",
        "A runaway loop: it never stops",
        "Stale data: an old price",
      ],
      answer: 2,
      why: "No single order is wrong. The count is: 40 orders a second, and no stop when they fill. That is a runaway loop.",
      say: "In the bad morning every order is five hundred shares, the size the algo should send. Which shape is it? Tap the answer you think is right.",
      teaches: heading("Cases", "The bad morning: a runaway loop"),
    }),
  ],
};

export default deck;
