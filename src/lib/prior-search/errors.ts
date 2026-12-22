// Why a public PDF could not be imported. Each reason has a message for the person and leads to the help card
// (spec §4.5, step 3): nothing here is retried around a block.

export type ImportErrorCode =
  | "bad_url"
  | "not_https"
  | "port"
  | "private"
  | "robots"
  | "robots_unavailable"
  | "redirects"
  | "blocked"
  | "not_found"
  | "http"
  | "not_pdf"
  | "too_large"
  | "timeout"
  | "network";

export class ImportError extends Error {
  constructor(
    readonly code: ImportErrorCode,
    detail?: string,
  ) {
    super(detail ?? code);
  }
}

export const IMPORT_ERROR_MESSAGES: Record<ImportErrorCode, string> = {
  bad_url: "Este link não parece válido. Copie o endereço completo do PDF.",
  not_https: "Só baixamos links seguros (https://). Abra o link no navegador e envie o arquivo você mesmo.",
  port: "Este link usa uma porta fora do padrão e não pode ser baixado pelo site.",
  private: "Este endereço não é um site público e não pode ser baixado.",
  robots: "O site não permite que robôs baixem este arquivo. Baixe no navegador e envie você mesmo.",
  robots_unavailable: "Não conseguimos conferir as regras do site para robôs (o site não respondeu). Tente mais tarde ou envie o arquivo você mesmo.",
  redirects: "O link redireciona vezes demais. Abra no navegador e envie o arquivo você mesmo.",
  blocked: "O site pediu login ou bloqueou o acesso. Não contornamos isso: baixe no navegador e envie você mesmo.",
  not_found: "O site respondeu que este arquivo não existe (404). Confira o link.",
  http: "O site não entregou o arquivo. Tente mais tarde ou envie você mesmo.",
  not_pdf: "O link não abre um PDF (talvez seja a página da prova). Abra a página e copie o link do PDF.",
  too_large: "O PDF passa de 50 MB, o limite do site.",
  timeout: "O site demorou demais para responder (mais de 60 segundos). Tente mais tarde ou envie você mesmo.",
  network: "Não foi possível falar com o site. Confira o link ou envie o arquivo você mesmo.",
};

export function importErrorMessage(error: unknown) {
  return error instanceof ImportError ? IMPORT_ERROR_MESSAGES[error.code] : IMPORT_ERROR_MESSAGES.network;
}
