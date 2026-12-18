import { describe, expect, it } from "vitest";
import { currencyName, currencySymbol, formatTyped, money } from "./format";

describe("formatTyped", () => {
  it("agrupa miles con punto", () => {
    expect(formatTyped("1234567")).toBe("1.234.567");
    expect(formatTyped("1.234.5678")).toBe("12.345.678");
  });
  it("usa coma decimal con máximo 2 decimales", () => {
    expect(formatTyped("1234,567")).toBe("1.234,56");
    expect(formatTyped("0,5")).toBe("0,5");
    expect(formatTyped(",5")).toBe("0,5");
  });
  it("ignora letras y ceros a la izquierda", () => {
    expect(formatTyped("ab007")).toBe("7");
    expect(formatTyped("")).toBe("");
  });
});

describe("money en guaraníes", () => {
  it("formatea PYG con el formato paraguayo y sin decimales", () => {
    expect(money(1234567, "PYG").replace(/\u00a0/g, " ")).toBe("Gs. 1.234.567");
    expect(money(0, "PYG").replace(/\u00a0/g, " ")).toBe("Gs. 0");
    expect(currencySymbol("PYG")).toBe("Gs");
    expect(currencyName("PYG")).toBe("guaraníes");
  });
});
