import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

// Plan §6 Playwright flow, in Verify.MN mock mode: guest cart → sign up → checkout → QPay page → "pay" (signed mock
// callback through the real callback route) → success → the order shows as paid under /account/orders.
// The @example.com shopper and everything they created are removed in e2e/teardown.ts (stock is restored).

test("guest cart to paid order (mock QPay)", async ({ page }) => {
  // Guest adds a single-variant product.
  await page.goto("/products/speckled-mug-set");
  await page.getByRole("button", { name: /Сагсанд нэмэх/ }).click();
  await expect(page.getByRole("dialog", { name: "Таны сагс (1)" })).toBeVisible();
  await page.waitForLoadState("networkidle"); // the drawer is optimistic: let the server action set the cart cookie

  // Sign up; the guest cart merges into the new account.
  await page.goto("/auth/sign-up?next=/checkout");
  await page.getByLabel("Нэр").fill("Е2Е Тест");
  await page.getByLabel("Имэйл").fill(`e2e-${randomUUID()}@example.com`);
  await page.getByLabel("Нууц үг").fill(`Pw-${randomUUID()}`);
  await page.getByRole("button", { name: "Бүртгүүлэх" }).click();
  await expect(page).toHaveURL(/\/checkout$/, { timeout: 20_000 });

  // Checkout form.
  await page.getByLabel("Утасны дугаар").fill("99112233");
  await page.getByLabel("Дүүрэг").selectOption("Баянгол");
  await page.getByLabel("Хороо").fill("3");
  await page.getByLabel("Дэлгэрэнгүй хаяг").fill("1-р байр, 2-р орц, 12 тоот");
  await page.getByRole("button", { name: /QPay-ээр төлөх/ }).click();
  await expect(page).toHaveURL(/\/checkout\/pay\/\d+/, { timeout: 20_000 });
  const orderId = page.url().match(/pay\/(\d+)/)![1];

  // Mock payment → success page reads the paid order from the database, not from the URL.
  await page.getByRole("button", { name: /Төлбөр дууриах/ }).click();
  await expect(page).toHaveURL(/\/checkout\/success/, { timeout: 30_000 });
  await expect(page.getByText(`ORD-${orderId}`).first()).toBeVisible();
  await page.screenshot({ path: "e2e/screenshots/desktop/checkout-success.png", fullPage: true });

  // The account shows it as paid; the detail page has no "continue payment" button any more.
  await page.goto("/account/orders");
  const card = page.locator("div", { hasText: `ORD-${orderId}` }).filter({ hasText: "Төлөгдсөн" }).first();
  await expect(card).toBeVisible();
  await page.goto(`/account/orders/${orderId}`);
  await expect(page.getByRole("heading", { name: `ORD-${orderId}` })).toBeVisible();
  await expect(page.getByRole("link", { name: "Төлбөр үргэлжлүүлэх" })).toHaveCount(0);
  await page.screenshot({ path: "e2e/screenshots/desktop/account-order.png", fullPage: true });
});
