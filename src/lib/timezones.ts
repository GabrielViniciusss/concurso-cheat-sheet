export const BRAZIL_TIMEZONES = [
  { value: "America/Noronha", label: "Fernando de Noronha (UTC−2)" },
  { value: "America/Recife", label: "Recife, PE (UTC−3)" },
  { value: "America/Sao_Paulo", label: "Brasília, São Paulo e Sul/Sudeste (UTC−3)" },
  { value: "America/Bahia", label: "Salvador, BA (UTC−3)" },
  { value: "America/Fortaleza", label: "Fortaleza, CE, e Nordeste (UTC−3)" },
  { value: "America/Maceio", label: "Maceió, AL, e Aracaju, SE (UTC−3)" },
  { value: "America/Belem", label: "Belém, PA, e Amapá (UTC−3)" },
  { value: "America/Araguaina", label: "Tocantins (UTC−3)" },
  { value: "America/Santarem", label: "Oeste do Pará (UTC−3)" },
  { value: "America/Cuiaba", label: "Cuiabá, MT (UTC−4)" },
  { value: "America/Campo_Grande", label: "Campo Grande, MS (UTC−4)" },
  { value: "America/Manaus", label: "Manaus, AM (UTC−4)" },
  { value: "America/Porto_Velho", label: "Porto Velho, RO (UTC−4)" },
  { value: "America/Boa_Vista", label: "Boa Vista, RR (UTC−4)" },
  { value: "America/Rio_Branco", label: "Rio Branco, AC (UTC−5)" },
  { value: "America/Eirunepe", label: "Oeste do Amazonas (UTC−5)" },
] as const;

export function isValidTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("pt-BR", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
