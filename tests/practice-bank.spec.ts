import { expect, test } from "@playwright/test";
import { problemIndex } from "../src/data/bank";

const exercise = problemIndex.find(({ id }) => id === "jc935-3-2-1-10")!;
const chapterChunk = /\/assets\/(ch0[1-8])-[^/]+\.js$/;

test.beforeEach(async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 360, height: 740 });
});

test("chapter navigation supports arrows and swipes and remembers submitted questions", async ({ page }) => {
  await page.addInitScript(() => {
    const key = "mc-learning-v1";
    if (localStorage.getItem(key)) return;
    const attempt = { correct: false, answer: "0", at: "2026-01-01T00:00:00Z", hints: 0 };
    localStorage.setItem(key, JSON.stringify({
      completed: [], lastLesson: "limit",
      attempts: [{ ...attempt, problemId: "p7" }, ...Array.from({ length: 499 }, () => ({ ...attempt, problemId: "p9" }))],
    }));
  });
  await page.goto("/#/practice?chapter=1&problem=p8");
  await page.getByRole("button", { name: "切换到后一道题" }).click();
  await expect(page).toHaveURL(/[?&]problem=p9(?:&|$)/);
  await expect(page).toHaveURL(/[?&]chapter=1(?:&|$)/);
  await page.getByRole("button", { name: "上一题" }).click();
  await expect(page).toHaveURL(/[?&]problem=p8(?:&|$)/);

  const heading = page.locator(".practice-focus-paper").getByRole("heading", {
    name: problemIndex.find(({ id }) => id === "p8")!.title, level: 1,
  });
  await expect(heading).toBeVisible();
  const session = await page.context().newCDPSession(page);
  const swipe = async (dx: number, dy: number) => {
    const bounds = (await heading.boundingBox())!;
    const x = Math.round(bounds.x + bounds.width * 0.7);
    const y = Math.round(bounds.y + bounds.height / 2);
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + dx, y: y + dy }] });
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  try {
    await swipe(-10, -95);
    await expect(page).toHaveURL(/[?&]problem=p8(?:&|$)/);
    // Let the vertical fling settle and ensure the sticky header no longer covers the swipe target.
    await heading.click({ trial: true });
    await swipe(-140, -2);
  } finally {
    await session.detach();
  }
  await expect(page).toHaveURL(/[?&]problem=p9(?:&|$)/);
  await page.getByRole("button", { name: "上一题" }).click();
  await expect(page.getByRole("heading", { name: "含负号的第二个重要极限" })).toBeVisible();
  await page.getByRole("textbox").fill("-6");
  await page.getByRole("button", { name: "检查答案" }).click();
  await expect(page.getByText("回答正确。", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "题目列表" }).click();
  const dialog = page.getByRole("dialog", { name: "题目列表" });
  await dialog.getByRole("button", { name: "已做", exact: true }).click();
  await expect(dialog.getByRole("status")).toHaveText("找到 3 道题");
  await expect(dialog.getByRole("button", { name: /已答对/ })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /第 7 题.*已做待复习/ })).toBeVisible();
});

test("keeps the question controls in place when repeatedly crossing the ELI5 boundary", async ({ page }) => {
  const first = "p241";
  const next = "jc935-5-1-1";
  await page.goto(`/#/practice?chapter=5&problem=${first}`);
  const toolbar = page.locator(".practice-toolbar");
  await toolbar.evaluate((element) => element.setAttribute("data-test-instance", "original"));
  const position = await toolbar.boundingBox();
  expect(position).not.toBeNull();
  const nextArrow = toolbar.getByRole("button", { name: /切换到后一道题|下一题/ });
  const previousArrow = toolbar.getByRole("button", { name: "上一题" });
  for (let repetition = 0; repetition < 3; repetition++) {
    for (const [arrow, id] of [[nextArrow, next], [previousArrow, first]] as const) {
      await arrow.click();
      await expect(page).toHaveURL(new RegExp(`[?&]problem=${id}(?:&|$)`));
      await expect(page.getByRole("heading", { name: problemIndex.find((entry) => entry.id === id)!.title })).toBeVisible();
      await expect(toolbar).toHaveAttribute("data-test-instance", "original");
      const current = await toolbar.boundingBox();
      expect(Math.abs(current!.y - position!.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(current!.x - position!.x)).toBeLessThanOrEqual(1);
    }
  }
});

test("search combines chapter, teaching and method filters before opening a question", async ({ page }) => {
  await page.goto("/#/practice");
  await page.getByRole("button", { name: "题目列表" }).click();
  const dialog = page.getByRole("dialog", { name: "题目列表" });
  const search = dialog.getByRole("searchbox", { name: "搜索题目" });
  await search.fill("ＪＣ９３５-３-２-１-１０");
  await expect(dialog.getByRole("status")).toHaveText("找到 1 道题");
  await expect(dialog.getByRole("button", { name: new RegExp(exercise.title) })).toBeVisible();
  await dialog.getByRole("button", { name: /^第二章：/ }).click();
  await expect(dialog.getByRole("status")).toHaveText("找到 0 道题");
  await dialog.getByRole("button", { name: /^第三章：/ }).click();
  await dialog.getByRole("button", { name: "有 ELI5", exact: true }).click();
  await dialog.getByRole("button", { name: "有逐步提示", exact: true }).click();
  await dialog.getByRole("group", { name: "按错因标签筛选" })
    .getByRole("button", { name: "洛必达法则与未定式" }).click();
  await expect(dialog.getByRole("status")).toHaveText("找到 1 道题");
  await search.fill(exercise.source!);
  await expect(dialog.getByRole("status")).toHaveText("找到 1 道题");
  await expect(search).toBeVisible();
  expect(await search.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await dialog.getByRole("button", { name: new RegExp(exercise.title) }).click();
  await expect(page.getByRole("heading", { name: exercise.title, exact: true })).toBeVisible();
  await expect(page).toHaveURL(/problem=jc935-3-2-1-10/);
  await expect(page.getByRole("button", { name: "一步一步教我" })).toBeVisible();
});

test.describe("production chapter chunks", () => {
  test.skip(!process.env.ELI5_OFFLINE_TEST, "Use the built PWA preview.");
  test.use({ serviceWorkers: "block" });

  test("the home page and search do not load any unselected chapter", async ({ page }) => {
    const requested = new Set<string>();
    page.on("request", (request) => {
      const match = new URL(request.url()).pathname.match(chapterChunk);
      if (match) requested.add(match[1]);
    });
    await page.goto("/#/");
    await expect(page.locator('nav a[href="#/practice"]:visible').first()).toBeVisible();
    expect([...requested]).toEqual([]);
    await page.goto("/#/practice");
    await expect(page.getByRole("heading", { name: problemIndex[0].title })).toBeVisible();
    expect([...requested]).toEqual(["ch01"]);
    await page.getByRole("button", { name: "题目列表" }).click();
    const dialog = page.getByRole("dialog", { name: "题目列表" });
    await dialog.getByRole("searchbox").fill(exercise.id);
    await expect(dialog.getByRole("status")).toHaveText("找到 1 道题");
    expect([...requested]).toEqual(["ch01"]);
    await dialog.getByRole("button", { name: new RegExp(exercise.title) }).click();
    await expect(page.getByRole("heading", { name: exercise.title })).toBeVisible();
    expect([...requested].sort()).toEqual(["ch01", "ch03"]);
  });
});

test("the PWA precaches every chapter and can navigate between them offline", async ({ page, context }) => {
  test.skip(!process.env.ELI5_OFFLINE_TEST, "Use the built PWA preview.");
  await page.goto("/#/");
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  const chapters = await page.evaluate(async (pattern) => {
    const urls = (await Promise.all((await caches.keys()).map(async (key) => (await caches.open(key)).keys()))).flat();
    return [...new Set(urls.map(({ url }) => new URL(url).pathname.match(new RegExp(pattern))?.[1]).filter(Boolean))].sort();
  }, chapterChunk.source);
  expect(chapters).toEqual(["ch01", "ch02", "ch03", "ch04", "ch05", "ch06", "ch07", "ch08"]);
  await context.setOffline(true);
  const offline = await context.newPage();
  for (const ch of [1, 3, 8]) {
    const entry = problemIndex.find((p) => p.ch === ch)!;
    await offline.goto("/#/practice?problem=" + entry.id);
    await expect(offline.getByRole("heading", { name: entry.title, exact: true })).toBeVisible();
    await expect(offline.locator(".formula .katex").first()).toBeVisible();
  }
});
