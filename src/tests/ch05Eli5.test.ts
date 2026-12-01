import { expect, it } from "vitest";
import katex from "katex";
import { sectionOf } from "../../scripts/ch05-sections";
import { formulaById, formulas } from "../data/formulas";
import { problems } from "./bankFixture";

const chapter = problems.filter((row) => row.chapter === 5);
const sections = [...new Set(chapter.map(sectionOf))];
const normalize = (value: string) => value.normalize("NFKC").replace(/\s+/g, "");
const banned = [
  "确定解题依据", "先对照原题，判断从哪条关系开始推导", "把这一步用到一题新题",
  "先用刚才的办法处理新式子", "换一道题，自己走一遍", "写下决定解法的那一步",
  "保留到六位", "保留六位", "近处半径", "远处门槛", "输出容差", "输入距离", "输出误差",
].map(normalize);

it("renders Chapter 5 formulas and cloze cards with strict KaTeX", () => {
  expect(formulaById.size).toBe(formulas.length);
  for (const formula of formulas.filter(({ chapter }) => chapter === 5)) {
    for (const tex of [formula.latex, ...formula.cloze.flatMap(({ latex, answer }) => [latex, answer])]) {
      expect(() => katex.renderToString(tex, { throwOnError: true, strict: "error" }), formula.id).not.toThrow();
    }
    expect(formula.cloze.every(({ latex }) => latex !== formula.latex), formula.id).toBe(true);
  }
});

it("accounts for all Chapter 5 IDs and formula references", () => {
  expect(chapter).toHaveLength(301);
  expect(new Set(chapter.map(({ id }) => id)).size).toBe(301);
  expect(Object.fromEntries(sections.map((key) => [key, chapter.filter((row) => sectionOf(row) === key).length])))
    .toEqual({ 1: 33, 2: 37, 3: 45, 4: 14, 5: 16, core: 34, review: 46, "6-2": 44, "6-3": 12, "6-review": 20 });
  for (const row of chapter) {
    expect(row.formulaIds?.every((id) => formulaById.has(id)) ?? true, row.id).toBe(true);
  }
});

const selection = process.env.CH05_ELI5_SECTIONS;
const requested = selection === "all" ? sections : selection?.split(",").map((part) => part.trim()) ?? [];
it("recognizes every explicitly requested Chapter 5 section", () => {
  for (const section of requested) expect(sections, section).toContain(section);
});

for (const section of sections) {
  const rows = chapter.filter((row) => sectionOf(row) === section);
  if (!requested.includes(section) && !rows.some((row) => row.teaching || row.guidedHints?.length)) continue;

  it(`validates complete bespoke Chapter 5 section ${section}`, () => {
    const signatures = new Set<string>();
    const checkFormula = (tex: string, id: string) => {
      expect(tex?.trim(), id).toBeTruthy();
      expect(() => katex.renderToString(tex, { throwOnError: true, strict: "error" }), id).not.toThrow();
    };
    for (const { id, guidedHints, teaching, formulaIds } of rows) {
      expect(formulaIds?.length ?? 0, id).toBeGreaterThan(0);
      expect(guidedHints, id).toHaveLength(3);
      expect(teaching?.steps, id).toHaveLength(3);
      checkFormula(teaching!.solution, id);
      for (const hint of guidedHints!) {
        expect(hint.change?.trim() && hint.text?.trim(), id).toBeTruthy();
        checkFormula(hint.formula, id);
      }
      for (const [index, step] of teaching!.steps.entries()) {
        expect(step.id, id).toBe(`${id}-${index + 1}`);
        checkFormula(step.formula, id);
        expect(step.goal?.trim() && step.plain?.trim() && step.detail?.trim(), id).toBeTruthy();
        expect(normalize(step.detail), id).not.toMatch(/^(完成|证毕|验证完毕)[。.]?$/);
        if (index < 2) expect(step.check?.choices, id).toHaveLength(3);
      }
      expect(teaching!.steps.filter((step) => step.transfer), id).toHaveLength(1);
      const prose = normalize(JSON.stringify({ guidedHints, teaching }));
      for (const phrase of banned) expect(prose, id).not.toContain(phrase);
      const signature = teaching!.steps.map(({ goal, plain, detail }) =>
        normalize(goal + plain + detail)).join("|");
      expect(signatures.has(signature), `${id}: repeated three-step explanation`).toBe(false);
      signatures.add(signature);
    }
  });
}
