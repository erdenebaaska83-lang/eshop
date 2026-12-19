import { describe, expect, it } from "vitest";
import { toCsv, ubDayStart } from "@/lib/csv";
import { slugify } from "@/lib/slug";

describe("finance CSV", () => {
  it("adds a BOM, CRLF lines and RFC 4180 quoting", () => {
    expect(toCsv([["Нэр", "Дүн"], ['Бат "Б", ХХК', 245000], ["мөр\nхоёр", null]])).toBe('\uFEFFНэр,Дүн\r\n"Бат ""Б"", ХХК",245000\r\n"мөр\nхоёр",\r\n');
  });

  it("neutralizes formula injection in text but keeps negative numbers numeric", () => {
    const csv = toCsv([["=HYPERLINK(\"x\")", "+1", "-2", "@SUM(A1)", -5000]]);
    expect(csv).toBe("\uFEFF\"'=HYPERLINK(\"\"x\"\")\",'+1,'-2,'@SUM(A1),-5000\r\n");
  });

  it("reads Ulaanbaatar days (UTC+8) and rejects impossible dates", () => {
    expect(ubDayStart("2026-12-18")?.toISOString()).toBe("2026-12-17T16:00:00.000Z");
    expect(ubDayStart("2026-02-30")).toBeNull();
    expect(ubDayStart("18.12.2026")).toBeNull();
    expect(ubDayStart("")).toBeNull();
  });
});

describe("slugify", () => {
  it("transliterates Mongolian Cyrillic", () => {
    expect(slugify("Ноолууран малгай")).toBe("nooluuran-malgai");
    expect(slugify("Өндөр ширээ — Хуш")).toBe("undur-shiree-khush");
    expect(slugify("  Linen Lamp №2 ")).toBe("linen-lamp-no2");
  });
});
