import { describe, expect, it } from "vitest";
import { claimsProposal } from "./claims";

describe("claimsProposal", () => {
  it("spots an announced proposal", () => {
    expect(claimsProposal("Deixei uma proposta de cronograma de 2 dias para você.")).toBe(true);
    expect(claimsProposal("Propus dois dias de Português.")).toBe(true);
    expect(claimsProposal("Confira a proposta abaixo.")).toBe(true);
  });
  it("ignores answers that only talk about proposals", () => {
    expect(claimsProposal("Quer que eu faça uma proposta de cronograma?")).toBe(false);
    expect(claimsProposal("A crase ocorre antes de palavra feminina.")).toBe(false);
  });
});
