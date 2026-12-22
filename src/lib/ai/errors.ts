export type AiErrorCode = "not_configured" | "quota_user" | "quota_global" | "unavailable" | "blocked" | "invalid_output";

export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    detail?: string,
  ) {
    super(detail ?? code);
  }
}

export const AI_ERROR_MESSAGES: Record<AiErrorCode, string> = {
  not_configured: "A IA não está configurada neste site. O resto continua funcionando.",
  quota_user: "Você usou toda a sua cota de IA deste mês. Ela renova no dia 1º; o resto do site continua funcionando.",
  quota_global: "A IA do site atingiu o limite deste mês. Ela volta no dia 1º; o resto do site continua funcionando.",
  unavailable: "A IA não respondeu agora (serviço ocupado ou fora do ar). Tente de novo em alguns minutos.",
  blocked: "A IA recusou este pedido. Reformule ou faça sem a IA.",
  invalid_output: "A IA respondeu num formato inesperado. Tente de novo.",
};

export function aiErrorMessage(error: unknown) {
  return error instanceof AiError ? AI_ERROR_MESSAGES[error.code] : AI_ERROR_MESSAGES.unavailable;
}
