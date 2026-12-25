import { Script } from "node:vm";
import { manifestSchema } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { labFiles, labHtml, labManifest } from "../src/buy-side-desk/lab-page";
import { labScript } from "../src/buy-side-desk/lab-script";
import { closeLab, ticketLab } from "../src/buy-side-desk/lab-tables";
import type { Lab, LabStep } from "../src/buy-side-desk/lab-types";
import { CLOSE_LAB } from "../src/buy-side-desk-lab-close";
import { TICKET_LAB } from "../src/buy-side-desk-lab-ticket";

describe("the script of a buy-side lab", () => {
  it("parses as JavaScript with the tools of the order ticket", () => {
    const script = labScript(["size", "check", "hedge", "exit"]);
    // A Script is parsed when it is made, and is never run here.
    expect(() => new Script(script)).not.toThrow();
  });

  it("parses as JavaScript with the tools of the evening close", () => {
    const script = labScript(["impact", "explain", "reconcile", "mandate"]);
    expect(() => new Script(script)).not.toThrow();
  });

  it("refuses a tool that it has no script for", () => {
    expect(() => labScript(["size", "nope"])).toThrow(/no tool "nope"/);
  });
});

const html = labHtml(TICKET_LAB);
const sections = html.match(/<section [\s\S]*?<\/section>/g) ?? [];

/** The lab with its steps changed. */
const withSteps = (change: (steps: readonly LabStep[]) => LabStep[]): Lab => ({
  ...TICKET_LAB,
  steps: change(TICKET_LAB.steps),
});

describe("the page of a buy-side lab", () => {
  it("has one section a step, with what the shell needs", () => {
    expect(sections).toHaveLength(TICKET_LAB.steps.length);
    TICKET_LAB.steps.forEach((s, i) => {
      const section = sections[i] ?? "";
      expect(section).toContain(
        `data-step="${String(i + 1)}" data-q="${s.question.id}" data-answer="${String(s.question.answer)}" data-tool="${s.tool}" hidden>`,
      );
      expect(
        section.match(/<button type="button" [^>]*data-study-choice/g),
      ).toHaveLength(s.question.options.length);
      for (const name of ["why", "after", "review", "locked", "tool"]) {
        expect(section).toContain(`class="${name}"`);
      }
    });
    expect(html).toMatch(/<button[^>]* id="next" data-study-next disabled>/);
    expect(html).toContain('id="back"');
    expect(html).toContain('id="bar"');
  });

  it("has buttons for its only controls, and no address outside itself", () => {
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).not.toMatch(/<(input|select|textarea|a)[\s>]/);
    const body = html.slice(html.indexOf("<body>"));
    for (const button of body.match(/<button[^>]*>/g) ?? []) {
      expect(button).toContain('type="button"');
    }
  });

  it("holds the tables as data, and a script that parses", () => {
    const json = /id="lab-data">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
    expect(JSON.parse(json)).toEqual(ticketLab);
    const script = html.split("<script>").at(-1)?.split("</script>")[0] ?? "";
    expect(script).toContain("study.onStart");
    // A Script is parsed when it is made, and is never run here.
    expect(() => new Script(script)).not.toThrow();
  });

  it("shows the facts that the tools' rows are worked out from", () => {
    const [, check = "", hedge = ""] = sections;
    expect(check).toContain("The stock: beta 1.0, trading A$20m a day.");
    expect(check).toContain('<td class="n" colspan="3">');
    expect(hedge.indexOf("Net before the buy")).toBeGreaterThan(-1);
    expect(hedge.indexOf("Net before the buy")).toBeLessThan(
      hedge.indexOf("Net after the buy"),
    );
    expect(hedge).toMatch(/Net before the buy<\/th><td class="n">2%</);
    expect(hedge).toContain("The book's net is 2% before the buy.");
    expect(hedge).toContain("then hedge the book's net.");
    expect(hedge).toContain("a round number for illustration");
  });

  it("escapes the words of a step", () => {
    const marked = labHtml(
      withSteps(([first, ...rest]) => [
        ...(first ? [{ ...first, heading: 'A <b> & "c"' }] : []),
        ...rest,
      ]),
    );
    expect(marked).toContain("A &lt;b&gt; &amp; &quot;c&quot;");
  });

  it("refuses a lab that it cannot make a working page of", () => {
    expect(() => labHtml(withSteps(() => []))).toThrow(/no step/);
    expect(() =>
      labHtml(withSteps((steps) => steps.map((s) => ({ ...s, tool: "nope" })))),
    ).toThrow(/no tool "nope"/);
    expect(() =>
      labHtml(withSteps((steps) => [...steps, ...steps.slice(0, 1)])),
    ).toThrow(/"size" is used twice/);
  });

  it("has a manifest the app accepts, with the steps' questions in order", () => {
    const manifest = manifestSchema.parse(
      JSON.parse(labManifest(TICKET_LAB)) as unknown,
    );
    expect(manifest).toMatchObject({
      id: TICKET_LAB.id,
      kind: "html",
      entry: "index.html",
      minutes: 8,
    });
    expect(manifest.questions).toEqual(
      TICKET_LAB.steps.map(({ question: q }, i) => ({
        id: q.id,
        prompt: q.stem,
        options: q.options,
        answer: q.answer,
        why: q.why,
        slide: i + 1,
      })),
    );
    expect(labFiles(TICKET_LAB)).toEqual({
      "manifest.json": labManifest(TICKET_LAB),
      "index.html": html,
    });
  });
});

describe("the page of the evening-close lab", () => {
  const page = labHtml(CLOSE_LAB);
  const [impact = "", explain = "", reconcile = "", mandate = ""] =
    page.match(/<section [\s\S]*?<\/section>/g) ?? [];

  it("holds its tables, its buttons and no address", () => {
    const json = /id="lab-data">([\s\S]*?)<\/script>/.exec(page)?.[1] ?? "";
    expect(JSON.parse(json)).toEqual(closeLab);
    expect(page).not.toMatch(/https?:\/\//);
    expect(page).not.toMatch(/<(input|select|textarea|a)[\s>]/);
    expect(manifestSchema.parse(JSON.parse(labManifest(CLOSE_LAB))).id).toBe(
      CLOSE_LAB.id,
    );
  });

  it("shows the facts that each tool's rows are worked out from", () => {
    expect(impact).toContain('<td class="n">2%</td>');
    expect(impact).toContain('<td class="n">30 bps</td>');
    expect(impact).toContain(
      "Left is the edge less the impact. Impact only: the spread and fees come on top.",
    );
    expect(explain).toContain(
      `<th scope="row">Change in the fund's value</th><td class="n">+A$4,571</td>`,
    );
    expect(reconcile).toContain("the price of the fill, A$10.10");
    expect(mandate).toContain('<td class="n">A$10.4m</td>');
    expect(mandate).toContain("flag at 3%, halve at 5%, stop at 7.5%");
  });

  it("has a real button on each row that can be tapped", () => {
    for (const k of [0, 1, 2, 3]) {
      expect(reconcile).toContain(
        `<button type="button" id="rec-row-${String(k)}" disabled>`,
      );
    }
  });

  it("adds a tool's styles only to a page that has the tool", () => {
    expect(page).toContain("#impact-share {");
    expect(html).not.toContain("#impact-share");
  });
});
