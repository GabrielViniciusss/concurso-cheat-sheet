// Supabase Auth error codes → messages people can act on.
const MESSAGES: Record<string, string> = {
  invalid_credentials: "E-mail ou senha incorretos.",
  email_not_confirmed:
    "Confirme seu e-mail antes de entrar. Procure a mensagem na caixa de entrada e no spam.",
  user_already_exists: "Já existe uma conta com esse e-mail.",
  email_exists: "Já existe uma conta com esse e-mail.",
  weak_password: "Senha fraca. Use pelo menos 8 caracteres, misturando letras e números.",
  same_password: "A nova senha precisa ser diferente da atual.",
  email_address_invalid: "Esse e-mail não parece válido.",
  over_email_send_rate_limit:
    "Muitos e-mails enviados em pouco tempo. Espere alguns minutos e tente de novo.",
  over_request_rate_limit: "Muitas tentativas seguidas. Espere um pouco e tente de novo.",
  signup_disabled: "Novos cadastros estão desativados no momento.",
  otp_expired: "Esse link expirou ou já foi usado. Peça um novo.",
  session_not_found: "Sua sessão expirou. Entre de novo.",
  user_not_found: "Conta não encontrada.",
};

export const GENERIC_ERROR = "Algo deu errado. Tente de novo em instantes.";

export function authErrorMessage(error: { code?: string | null } | null | undefined): string {
  if (!error) return GENERIC_ERROR;
  return (error.code && MESSAGES[error.code]) || GENERIC_ERROR;
}
