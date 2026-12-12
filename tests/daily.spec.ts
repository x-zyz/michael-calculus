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
