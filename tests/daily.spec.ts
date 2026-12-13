import { test, expect } from "@playwright/test";

test("每日一题优先复习，刷新不换题，跨日轮换", async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 4, 8, 12) });
  await page.goto("/#/");
  await page.evaluate(() => {
    localStorage.removeItem("mc-daily-v1");
    localStorage.setItem("mc-learning-v1", JSON.stringify({
      attempts: [], questionResults: { p1: false }, completed: [], lastLesson: "limit",
    }));
  });
  await page.reload();
  const daily = page.getByRole("link", { name: /每日一题/ });
  await expect(daily).toHaveAttribute("href", "#/practice?problem=p1");
  await daily.click();
  await expect(page.getByRole("heading", { name: "约分后再求极限" })).toBeVisible();
  await page.goBack();
  await page.reload();
  await expect(daily).toHaveAttribute("href", "#/practice?problem=p1");
  await page.clock.fastForward(25 * 3600000);
  await expect(daily).not.toHaveAttribute("href", "#/practice?problem=p1");
  await expect(daily).toHaveAttribute("href", /practice\?problem=.+/);
});

test("手机首页的学习入口和首题提交按钮避开底栏", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Mobile navigation only");
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/#/");
  const navigation = page.getByRole("navigation", { name: "移动导航", exact: true });
  await expect(navigation).toBeVisible();
  const top = (await navigation.boundingBox())!.y;
  for (const name of [/开始学习/, /每日一题/]) {
    const link = page.getByRole("link", { name });
    await expect(link).toBeInViewport({ ratio: 1 });
    const bounds = (await link.boundingBox())!;
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(top);
  }
  await navigation.getByRole("link", { name: "练习", exact: true }).click();
  const submit = page.getByRole("button", { name: "检查答案" });
  await expect(submit).toBeVisible();
  const bounds = (await submit.boundingBox())!;
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(top);
});
