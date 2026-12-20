import { expect, test } from "@playwright/test";

// Phase 9: public pages render in Mongolian on desktop and phone, without page errors or sideways scrolling.
// Full-page screenshots land in e2e/screenshots/<project>/ for a visual check (not committed).

const PAGES: [name: string, path: string][] = [
  ["home", "/"],
  ["products", "/products"],
  ["product", "/products/speckled-mug-set"],
  ["category", "/categories/lighting"],
  ["visual-search", "/search/visual"],
  ["terms", "/legal/terms"],
  ["privacy", "/legal/privacy"],
  ["shipping-returns", "/legal/shipping-returns"],
  ["sign-in", "/auth/sign-in"],
  ["cart", "/cart"],
];

for (const [name, path] of PAGES) {
  test(`${name} renders`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const res = await page.goto(path);
    expect(res?.status()).toBeLessThan(400);
    await expect(page.locator("html")).toHaveAttribute("lang", "mn");
    await expect(page.locator("h1").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, "page scrolls sideways").toBeLessThanOrEqual(1);
    await page.screenshot({ path: `e2e/screenshots/${info.project.name}/${name}.png`, fullPage: true });
    expect(errors).toEqual([]);
  });
}

test("unknown page shows the Mongolian 404", async ({ page }) => {
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(page.locator("h1").first()).toBeVisible();
});

test("private areas redirect anonymous visitors to sign-in", async ({ page }) => {
  for (const path of ["/account", "/account/orders", "/admin"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/auth\/sign-in/);
  }
});
