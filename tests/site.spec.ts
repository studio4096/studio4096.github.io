import { expect, test } from "@playwright/test";
import form from "../src/configs/contact-form.json" with { type: "json" };

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

const manifest = {
  main_visual: { key: "cover.jpg" },
  list: [{ key: "one.jpg" }, { key: "two.jpg" }],
};

test.beforeEach(async ({ page, baseURL }) => {
  // モックに該当しない外部通信も遮断し、問い合わせの実送信を防ぐ。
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
  await expect(page.locator(".contact-form")).toBeVisible();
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

for (const [status, message] of [[0, "送信しました。"], [1, "送信に失敗しました。"]] as const) {
  test(`Contact 直アクセスと送信結果「${message}」`, async ({ page }) => {
    const payloads: unknown[] = [];
    await page.route("https://script.google.com/macros/s/*/exec", (route) => {
      const request = route.request();
      if (request.method() === "POST") payloads.push(request.postDataJSON());
      return route.fulfill({ json: { status } });
    });
    await page.goto("/contact");
    const values = ["山田", "test@example.com", status === 0 ? undefined : "studio", "お問い合わせ"];
    for (const [index, field] of form.items.entries()) {
      const input = page.getByLabel(field.title + (field.required ? "(*)" : ""), { exact: true });
      await expect(input).toHaveJSProperty("required", field.required);
      const value = values[index];
      if (value !== undefined) await input.fill(value);
    }
    const dialog = page.waitForEvent("dialog").then(async (dialog) => {
      await dialog.accept();
      return dialog.message();
    });
    await page.getByRole("button", { name: "Send Message" }).click();
    expect(await dialog).toBe(message);
    expect(payloads).toStrictEqual([{
      id: form.id,
      items: form.items.map(({ id }, i) => values[i] === undefined ? { id } : { id, value: values[i] }),
    }]);
  });
}
