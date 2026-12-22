import { describe, expect, it } from "vitest";
import { formatTokens, renewalDate, usagePercent } from "./format";

describe("AI usage format", () => {
  it("writes token counts in words", () => {
    expect(formatTokens(950)).toBe("950");
    expect(formatTokens(123_456)).toBe("123 mil");
    expect(formatTokens(1_250_000)).toBe("1,3 milhão");
    expect(formatTokens(20_000_000)).toBe("20 milhões");
  });
  it("caps the percentage", () => {
    expect(usagePercent(500, 1000)).toBe(50);
    expect(usagePercent(5000, 1000)).toBe(100);
  });
  it("says when the quota renews", () => {
    expect(renewalDate("2026-12-01")).toBe("1º de janeiro");
    expect(renewalDate("2026-03-01")).toBe("1º de abril");
  });
});
