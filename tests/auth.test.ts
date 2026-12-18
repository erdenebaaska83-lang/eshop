import { describe, expect, it } from "vitest";
import { safeNext, signInUrl } from "@/lib/auth/next";

describe("safeNext (open-redirect guard)", () => {
  it.each(["/account", "/account/orders/1042", "/products?color=Цөцгий&page=2", "/checkout/pay/1001"])("accepts site path %s", (p) => {
    expect(safeNext(p)).toBe(p);
  });

  it.each([
    "//evil.example",
    "/\\evil.example",
    "https://evil.example",
    "javascript:alert(1)",
    "evil.example/account",
    "",
    "/\tevil",
    "/a\nb",
    "/" + "a".repeat(600),
  ])("rejects %j", (p) => {
    expect(safeNext(p)).toBeNull();
  });

  it("handles null/undefined", () => {
    expect(safeNext(null)).toBeNull();
    expect(safeNext(undefined)).toBeNull();
  });

  it("builds sign-in URLs only with safe targets", () => {
    expect(signInUrl("/account")).toBe("/auth/sign-in?next=%2Faccount");
    expect(signInUrl("//evil.example")).toBe("/auth/sign-in");
    expect(signInUrl()).toBe("/auth/sign-in");
  });
});
