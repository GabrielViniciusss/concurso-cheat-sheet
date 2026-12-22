// "Deixei uma proposta", "fiz a proposta", "propus"... The chat checks this against the proposals actually created.
export function claimsProposal(text: string): boolean {
  return /\b(deixei|criei|fiz|enviei|montei|preparei)\b[^.\n]{0,40}\bpropost|\bpropus\b|propost[ao]s? abaixo/i.test(text);
}
