import { problems, teachingByProblem } from "../src/tests/bankFixture";

import { expect, test, type Page } from "@playwright/test";
import plan from "../docs/eli5-production/chapter-one.json" with { type: "json" };


import { firstFocusedPracticeBatch, focusedPracticeLesson } from "../src/features/practice/focusedPracticeRollout";

const integratedBatchIds = new Set(plan.items.filter((row) => row.eli5 === "integrated").map((row) => row.id));
const batch = problems.filter((problem) => focusedPracticeLesson(problem) && integratedBatchIds.has(problem.id));
const firstBatch = batch.filter((problem) => firstFocusedPracticeBatch.has(problem.id));

async function checkFormulas(page: Page) {
  await expect(page.locator(".katex-error:visible")).toHaveCount(0);
  const clipped = await page.locator(".formula:visible").evaluateAll((items) => items
    .filter((item) => item.scrollWidth > item.clientWidth + 1)
    .map((item) => item.querySelector("annotation")?.textContent));
  expect.soft(clipped).toEqual([]);
}

test("first rollout batch contains six numerical and four written registered lessons", () => {
  expect(firstBatch).toHaveLength(10);
  expect(firstBatch.filter((problem) => "answer" in problem)).toHaveLength(6);
  expect(batch).toHaveLength(41);
  expect(batch.filter((problem) => "answer" in problem)).toHaveLength(29);
});

const expandedExamples = new Set([
  "jc935-1-1-1-2", "jc935-1-3-2-6", "jc935-1-10-1",
  "p12", "p129", "jc935-2-4-9-1", "jc935-2-5-10-1", "jc935-2-review-11",
]);
const chapterThree = Object.fromEntries(
  problems
    .filter((p) => (p.lessonId === "mvt" || p.lessonId === "lhopital") && teachingByProblem[p.id])
    .map((p) => [p.id, teachingByProblem[p.id]!]),
);
for (const problem of [...batch, ...problems.filter(({ id, chapter, teaching }) =>
  expandedExamples.has(id) || Object.hasOwn(chapterThree, id) || (chapter >= 4 && teaching))]) {
  const lesson = focusedPracticeLesson(problem)!;
  const batchTag = problem.chapter >= 4 ? ` @ch0${problem.chapter}` : "";
  test(problem.id + " completes the four-state flow" + batchTag, async ({ page, isMobile }) => {
    const desktopLayout = !isMobile && (problem.chapter >= 6 || Object.hasOwn(chapterThree, problem.id));
    await page.setViewportSize(desktopLayout ? { width: 1280, height: 860 } : { width: 360, height: 740 });
    if (problem.chapter >= 6) {
      await page.goto("/#/practice?ui=classic&problem=" + problem.id);
      const hints = page.getByRole("list", { name: "已展开的提示" });
      for (const [index, hint] of (problem.guidedHints ?? []).entries()) {
        await page.getByRole("button", { name: /^看下一步/ }).click();
        await expect(hints.getByRole("listitem")).toHaveCount(index + 1);
        await expect(hints.getByRole("listitem").nth(index).locator(":scope > .formula annotation")).toHaveText(hint.formula);
      }
      await expect(hints.getByRole("listitem")).toHaveCount(3);
      await checkFormulas(page);
    }
    await page.goto("/#/practice?problem=" + problem.id);
    const paper = page.locator(".practice-focus-paper");
    const initialFormula = await paper.locator(".formula annotation").first().textContent();
    await checkFormulas(page);
    const isSection32 = problem.lessonId === "lhopital" && Object.hasOwn(chapterThree, problem.id);
    const formulaTrigger = page.getByRole("button", { name: `公式表（${new Set(problem.formulaIds).size}）`, exact: true });
    if (isSection32) {
      await expect(formulaTrigger).toBeInViewport({ ratio: 1 });
      await formulaTrigger.click();
      const reference = page.getByRole(isMobile ? "dialog" : "region", { name: "公式表", exact: true });
      await expect(reference.locator(".formula")).toHaveCount(new Set(problem.formulaIds).size);
      await checkFormulas(page);
      await reference.getByRole("button", { name: "关闭公式表" }).click();
      await expect(formulaTrigger).toBeFocused();
    }
    await paper.getByRole("button", { name: "一步一步教我" }).click();
    if (isSection32) await expect(formulaTrigger).toBeInViewport({ ratio: 1 });
    const original = page.getByRole("region", { name: "原题" });
    await expect(original.locator("annotation")).toHaveText(initialFormula!);
    const guide = page.getByRole("region", { name: "ELI5 教学步骤" });
    for (const [index, step] of lesson.steps.entries()) {
      const reveal = guide.getByLabel("本步完整算式");
      if (step.check) {
        await expect(reveal).toHaveCount(0);
        await guide.getByRole("button", { name: step.check.choices[step.check.correct], exact: true }).click();
      }
      if (step.transfer) {
        await expect(reveal).toHaveCount(0);
        const transfer = guide.getByRole("form", { name: "迁移小题" });
        const answer = Number(step.transfer.answer.toFixed(12));
        await transfer.getByRole("textbox").fill(String(answer));
        await transfer.getByRole("button", { name: "检查迁移题" }).click();
        await expect(transfer.getByRole("status")).toContainText("答对了");
      }
      await expect(original).toBeInViewport();
      await expect(reveal).toBeVisible();
      await checkFormulas(page);
      const last = index === lesson.steps.length - 1;
      await guide.getByRole("button", { name: last ? "结束教学" : "下一步", exact: true }).click();
    }
    await paper.getByRole("button", { name: "查看完整解法" }).click();
    await checkFormulas(page);
    if ("answer" in problem) {
      await paper.getByRole("button", { name: "回去作答" }).click();
      await paper.getByRole("textbox").fill(String(problem.answer));
      await paper.getByRole("button", { name: "检查答案" }).click();
    } else {
      await expect(paper.getByRole("textbox")).toHaveCount(0);
      await paper.getByRole("button", { name: "核对后确认完成" }).click();
    }
    await expect(paper.getByRole("heading", { name: "提示辅助完成" })).toBeVisible();
    await paper.getByRole("button", { name: "重新练习" }).click();
    await expect(paper.getByRole("heading", { name: problem.title })).toBeVisible();
  });
}

test("written self-assessment can be independent or record a review without numeric grading", async ({ page }) => {
  await page.goto("/#/practice?problem=jc935-1-5-1-5");
  const paper = page.locator(".practice-focus-paper");
  await expect(paper.getByRole("textbox")).toHaveCount(0);
  await paper.getByRole("button", { name: "我独立完成了" }).click();
  await expect(paper.getByRole("heading", { name: "独立完成" })).toBeVisible();
  await paper.getByRole("button", { name: "重新练习" }).click();
  await paper.getByRole("button", { name: "查看完整解法" }).click();
  await expect(paper.getByRole("button", { name: "我独立完成了" })).toHaveCount(0);
  await paper.getByRole("button", { name: "还需复习" }).click();
  await expect(paper.getByRole("heading", { name: "需要复习" })).toBeVisible();
  await paper.getByRole("link", { name: "查看错题" }).click();
  await expect(page.getByRole("heading", { name: "保留差商里的一次变化" })).toBeVisible();
});
