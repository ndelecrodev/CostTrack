import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Mail } from 'lucide-react'
import { Button } from '@/components/Button'
import { Field } from '@/components/Field'
import { requestPasswordReset } from './api'
import { AuthCard } from './AuthCard'
import { emailSchema } from './schemas'
import s from './auth.module.css'

export function RecoverPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const parsed = emailSchema.safeParse(email)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Informe um e-mail válido.')
      return
    }
    setError('')
    setLoading(true)
    try {
      await requestPasswordReset(parsed.data)
    } catch {
      // Same answer either way: the screen never reveals whether the account exists.
    }
    setLoading(false)
    setSent(true)
  }

  if (sent) {
    return (
      <AuthCard>
        <div className={s.stack}>
          <span className={`${s.badgeIcon} ${s.badgeOk}`} aria-hidden="true">
            <Mail size={24} />
          </span>
          <div role="status">
            <h1 className={s.cardTitle}>Confira seu e-mail</h1>
            <p className={s.cardLead}>
              Se existir uma conta com esse e-mail, o link chega em alguns minutos. Ele vale por 1
              hora. Veja também a caixa de spam.
            </p>
          </div>
          <Link to="/entrar" className={s.back}>
            ← Voltar para o login
          </Link>
        </div>
      </AuthCard>
    )
  }

  return (
    <AuthCard>
      <div className={s.stack}>
        <div>
          <h1 className={s.cardTitle}>Recuperar senha</h1>
          <p className={s.cardLead}>
            Digite o e-mail da sua conta. Enviaremos um link para criar uma nova senha.
          </p>
        </div>
        <form onSubmit={onSubmit} noValidate className={s.stack}>
          <Field
            large
            label="E-mail"
            type="email"
            autoComplete="username"
            placeholder="voce@empresa.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error}
          />
          <Button type="submit" size="lg" block loading={loading}>
            Enviar link
          </Button>
        </form>
        <Link to="/entrar" className={s.back}>
          ← Voltar para o login
        </Link>
      </div>
    </AuthCard>
  )
}
