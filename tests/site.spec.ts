import { expect, test } from "@playwright/test";

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

const manifest = {
  main_visual: { key: "cover.jpg" },
  list: [{ key: "one.jpg" }, { key: "two.jpg" }],
};

test.beforeEach(async ({ page, baseURL }) => {
  // モックに該当しない外部通信も遮断する。
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(baseURL!).origin) return route.continue();
    if (url.hostname === "fonts.googleapis.com") {
      return route.fulfill({ contentType: "text/css", body: "" });
    }
    if (url.hostname === "res.cloudinary.com" && url.pathname.includes("/image/")) {
      return route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"/>',
      });
    }
    return route.abort();
  });
});

test("作品の表示順、画面幅ごとの列数、セッション内の再利用", async ({ page }) => {
  let requests = 0;
  await page.route("https://res.cloudinary.com/studio4096/raw/upload/artworks.json*", (route) => {
    requests++;
    return route.fulfill({
      json: manifest,
    });
  });
  await page.goto("/");
  await expect(page.locator(".brand img")).toHaveAttribute("src", /cover\.jpg/);
  const thumbnails = page.locator(".artwork-panel img");
  await expect(thumbnails).toHaveCount(2);
  await expect(thumbnails.first()).toHaveAttribute("src", /c_fill.*one\.jpg/);
  await expect(thumbnails.last()).toHaveAttribute("src", /c_fill.*two\.jpg/);
  for (const [width, columns] of [[640, 3], [641, 6]] as const) {
    await page.setViewportSize({ width, height: 844 });
    const grid = page.locator(".artwork-list");
    await expect.poll(() =>
      grid.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length),
    ).toBe(columns);
  }
  await page.getByRole("link", { name: "Contact" }).click();
  await expect(page.getByRole("heading", { name: "Contact" })).toBeVisible();
  await page.getByRole("link", { name: "Top" }).click();
  await expect(thumbnails).toHaveCount(2);
  expect(requests).toBe(1);
});

test("プレビューを左右にスワイプし、両端で止めて閉じる", async ({ page }) => {
  await page.addInitScript((data) => {
    sessionStorage.setItem("artworks", JSON.stringify(data));
  }, manifest);
  await page.goto("/");
  await page.locator(".artwork-panel").first().click();
  const preview = page.locator(".preview img");
  await expect(preview).toHaveAttribute("src", /c_limit.*one\.jpg/);
  const session = await page.context().newCDPSession(page);
  async function swipe(from: number, to: number) {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from, y: 400 }] });
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: to, y: 400 }] });
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
  for (let i = 0; i < 2; i++) {
    await swipe(300, 80);
    await expect(preview).toHaveAttribute("src", /two\.jpg/);
  }
  for (let i = 0; i < 2; i++) {
    await swipe(80, 300);
    await expect(preview).toHaveAttribute("src", /one\.jpg/);
  }
  await preview.click();
  await expect(preview).toBeHidden();
});

test("Contact には受付停止の案内を表示し、入力欄と送信処理を配信しない", async ({ page }) => {
  await page.goto("/contact");
  await expect(page.getByText("現在、フォームからのお問い合わせは受け付けておりません。")).toBeVisible();
  await expect(page.locator("form, input, textarea")).toHaveCount(0);
  expect(await page.content()).not.toContain("script.google.com");
});
