export const GENERIC_ERROR =
  'Não foi possível concluir agora. Tente de novo; se continuar, avise o administrador.'

interface DbErrorLike {
  code?: string
  message?: string
}

function isDbErrorLike(e: unknown): e is DbErrorLike {
  return typeof e === 'object' && e !== null && ('message' in e || 'code' in e)
}

/**
 * Business rules in the database raise messages already written in Portuguese
 * (SQLSTATE P0001 from `raise exception`, 42501 for permission). Those are shown as-is;
 * everything else gets a generic message so internals never leak to the screen.
 */
export function friendlyError(e: unknown, overrides: Record<string, string> = {}): string {
  if (!isDbErrorLike(e)) return generic(e)
  const code = e.code ?? ''
  const override = overrides[code]
  if (override) return override
  if ((code === 'P0001' || code === '42501') && e.message) return e.message
  return generic(e)
}

/** The screen shows the friendly text; the console keeps the real cause for whoever investigates. */
function generic(e: unknown): string {
  console.error('[costtrack]', e)
  return GENERIC_ERROR
}
