export const GENERIC_ERROR =
  'Não foi possível concluir agora. Tente de novo; se continuar, avise o administrador.'
export const NETWORK_ERROR = 'Sem conexão com o servidor. Verifique sua internet e tente de novo.'
export const SESSION_ERROR = 'Sua sessão expirou. Entre de novo para continuar.'
export const DUPLICATE_ERROR = 'Já existe um registro igual a este. Use outro nome ou valor.'
export const IN_USE_ERROR =
  'Este item está em uso em outros registros e não pode ser removido ou alterado assim.'
export const INVALID_VALUE_ERROR = 'Algum valor não foi aceito. Confira os campos e tente de novo.'
export const NOT_FOUND_ERROR =
  'Não encontramos este item. Ele pode ter sido removido por outra pessoa.'
export const RATE_LIMIT_ERROR =
  'Muitas tentativas em pouco tempo. Aguarde um instante e tente de novo.'

interface DbErrorLike {
  code?: string
  message?: string
  status?: number
}

function isDbErrorLike(e: unknown): e is DbErrorLike {
  return typeof e === 'object' && e !== null && ('message' in e || 'code' in e)
}

const NETWORK = /failed to fetch|networkerror|network request failed|load failed|fetch failed/i

/** What the person can do about it, by database or network code. Never shows raw technical text. */
const BY_CODE: Record<string, string> = {
  '23505': DUPLICATE_ERROR,
  '23503': IN_USE_ERROR,
  '23514': INVALID_VALUE_ERROR,
  '23502': INVALID_VALUE_ERROR,
  '22P02': INVALID_VALUE_ERROR,
  '22007': INVALID_VALUE_ERROR,
  '22003': INVALID_VALUE_ERROR,
  PGRST116: NOT_FOUND_ERROR,
  PGRST301: SESSION_ERROR,
  PGRST303: SESSION_ERROR,
  over_request_rate_limit: RATE_LIMIT_ERROR,
}

/**
 * Business rules in the database raise messages already written in Portuguese
 * (SQLSTATE P0001 from `raise exception`, 42501 for permission). Those are shown as-is.
 * Known technical failures (no connection, expired session, duplicates...) get a plain sentence that
 * says what happened and what to do; anything else gets a generic message so internals never leak.
 */
export function friendlyError(e: unknown, overrides: Record<string, string> = {}): string {
  if (!isDbErrorLike(e)) return generic(e)
  const code = e.code ?? ''
  const override = overrides[code]
  if (override) return override
  if ((code === 'P0001' || code === '42501') && e.message) return e.message
  const message = e.message ?? ''
  if (NETWORK.test(message)) return NETWORK_ERROR
  if (/jwt expired|invalid jwt|refresh token/i.test(message)) return SESSION_ERROR
  if (e.status === 429) return RATE_LIMIT_ERROR
  const known = BY_CODE[code]
  if (known) return known
  return generic(e)
}

/** The screen shows the friendly text; the console keeps the real cause for whoever investigates. */
function generic(e: unknown): string {
  if (e instanceof TypeError && NETWORK.test(e.message)) return NETWORK_ERROR
  console.error('[costtrack]', e)
  return GENERIC_ERROR
}
