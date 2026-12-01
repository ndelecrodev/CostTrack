import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, Check } from 'lucide-react'
import { PRODUCT_NAME } from '@/config'
import { BrandMark } from '@/components/BrandMark'
import { Button } from '@/components/Button'
import { Field, PasswordField } from '@/components/Field'
import { signIn } from './api'
import { useAuth } from './AuthProvider'
import { fieldErrors, loginSchema, type FieldErrors } from './schemas'
import s from './auth.module.css'

const LOGIN_FAILED = 'E-mail ou senha incorretos. Confira os dados e tente de novo.'

const PITCH = [
  'Um espaço para cada empresa ou negócio, com equipe e dados separados',
  'Orçamento x realizado sempre atualizado, por projeto e categoria',
  'Acesso por perfil em cada espaço: administrador, gestor e leitor',
]

export function LoginPage() {
  const { status, expired } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FieldErrors<'email' | 'password'>>({})
  const [banner, setBanner] = useState('')
  const [loading, setLoading] = useState(false)

  if (status === 'signed-in') return <Navigate to={from} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBanner('')
    const parsed = loginSchema.safeParse({ email, password })
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setLoading(true)
    try {
      await signIn(parsed.data.email, parsed.data.password)
      navigate(from, { replace: true })
    } catch {
      // One generic message: never reveal whether the e-mail exists.
      setBanner(LOGIN_FAILED)
      setLoading(false)
    }
  }

  return (
    <div className={s.split}>
      <section className={s.brandPane} data-theme="light">
        <div className={s.brandRow}>
          <span className={s.brandIcon} aria-hidden="true">
            <BrandMark size={28} />
          </span>
          <span className={s.brandName}>
            <span className={s.brandTitle}>{PRODUCT_NAME}</span>
            <span className={s.brandSub}>Gestão de recursos financeiros</span>
          </span>
        </div>
        <div className={s.pitch}>
          <h2 className={s.pitchTitle}>Cada negócio, cada projeto, num só lugar.</h2>
          <ul className={s.pitchList}>
            {PITCH.map((t) => (
              <li key={t}>
                <Check size={22} strokeWidth={2} aria-hidden="true" />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className={s.brandNote}>
          Uso interno. As contas são criadas pelo proprietário da plataforma.
        </p>
      </section>

      <section className={s.formPane}>
        <div className={s.formBox}>
          <div>
            <h1 className={s.title}>Entrar</h1>
            <p className={s.lead}>
              Use o e-mail e a senha criados para você pelo proprietário da plataforma.
            </p>
          </div>

          {expired && !banner && (
            <div role="status" className={s.banner}>
              <AlertCircle size={20} aria-hidden="true" />
              <span>Sua sessão expirou. Entre de novo para continuar.</span>
            </div>
          )}
          {banner && (
            <div role="alert" className={s.banner}>
              <AlertCircle size={20} aria-hidden="true" />
              <span>{banner}</span>
            </div>
          )}

          <form onSubmit={onSubmit} noValidate className={s.form}>
            <Field
              large
              label="E-mail"
              type="email"
              autoComplete="username"
              placeholder="voce@empresa.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={errors.email}
            />
            <div>
              <div className={s.labelRow}>
                <Link to="/recuperar" className={s.linkLg}>
                  Esqueci minha senha
                </Link>
              </div>
              <PasswordField
                large
                label="Senha"
                autoComplete="current-password"
                placeholder="Sua senha"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={errors.password}
              />
            </div>
            <Button type="submit" size="lg" block loading={loading}>
              {loading ? 'Entrando…' : 'Entrar'}
            </Button>
          </form>

          <p className={s.foot}>
            Ainda não tem acesso? Peça ao administrador para criar o seu usuário.
          </p>
        </div>
      </section>
    </div>
  )
}
