import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle } from 'lucide-react'
import { friendlyError } from '@/lib/errors'
import { Button } from '@/components/Button'
import { PasswordField } from '@/components/Field'
import { exchangeRecoveryCode, getSession, updatePassword } from './api'
import { AuthCard } from './AuthCard'
import { fieldErrors, newPasswordSchema, type FieldErrors } from './schemas'
import s from './auth.module.css'

type Phase = 'checking' | 'ready' | 'invalid'

/** A recovery code works once, so React StrictMode's double effect must not exchange it twice. */
const exchanges = new Map<string, Promise<void>>()

function exchangeOnce(code: string): Promise<void> {
  let p = exchanges.get(code)
  if (!p) {
    p = exchangeRecoveryCode(code)
    exchanges.set(code, p)
  }
  return p
}

/** With HashRouter the e-mail link arrives as `/?code=XXXX#/nova-senha`. */
function readCode(): string | null {
  return new URLSearchParams(window.location.search).get('code')
}

function cleanCodeFromUrl(): void {
  const url = new URL(window.location.href)
  url.searchParams.delete('code')
  window.history.replaceState(null, '', url.pathname + url.search + url.hash)
}

export function NewPasswordPage() {
  const navigate = useNavigate()
  const [phase, setPhase] = useState<Phase>('checking')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<FieldErrors<'password' | 'confirm'>>({})
  const [banner, setBanner] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let active = true
    const code = readCode()
    const check = code
      ? exchangeOnce(code).then(() => true)
      : getSession().then((session) => session !== null)
    check
      .then((ok) => {
        if (code) cleanCodeFromUrl()
        if (active) setPhase(ok ? 'ready' : 'invalid')
      })
      .catch(() => {
        if (code) cleanCodeFromUrl()
        if (active) setPhase('invalid')
      })
    return () => {
      active = false
    }
  }, [])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBanner('')
    const parsed = newPasswordSchema.safeParse({ password, confirm })
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setLoading(true)
    try {
      await updatePassword(parsed.data.password)
      navigate('/', { replace: true })
    } catch (err) {
      setBanner(friendlyError(err))
      setLoading(false)
    }
  }

  if (phase === 'checking') {
    return (
      <AuthCard>
        <p role="status" className={s.cardLead}>
          Verificando o link…
        </p>
      </AuthCard>
    )
  }

  if (phase === 'invalid') {
    return (
      <AuthCard>
        <div className={s.stack}>
          <span className={`${s.badgeIcon} ${s.badgeWarn}`} aria-hidden="true">
            <AlertCircle size={24} />
          </span>
          <div role="alert">
            <h1 className={s.cardTitle}>Link inválido ou expirado</h1>
            <p className={s.cardLead}>
              O link de recuperação vale por 1 hora e só pode ser usado uma vez. Peça um novo para
              continuar.
            </p>
          </div>
          <Link to="/recuperar" className={s.back}>
            Pedir novo link
          </Link>
        </div>
      </AuthCard>
    )
  }

  return (
    <AuthCard>
      <form onSubmit={onSubmit} noValidate className={s.stack}>
        <div>
          <h1 className={s.cardTitle}>Criar nova senha</h1>
          <p className={s.cardLead}>Use pelo menos 10 caracteres, com letras e números.</p>
        </div>
        {banner && (
          <div role="alert" className={s.banner}>
            <AlertCircle size={20} aria-hidden="true" />
            <span>{banner}</span>
          </div>
        )}
        <PasswordField
          large
          label="Nova senha"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />
        <PasswordField
          large
          label="Repita a nova senha"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={errors.confirm}
        />
        <Button type="submit" size="lg" block loading={loading}>
          Salvar e entrar
        </Button>
      </form>
    </AuthCard>
  )
}
