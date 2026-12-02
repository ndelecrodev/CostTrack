import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { PageHeader } from '@/app/Shell'
import { Button } from '@/components/Button'
import { Field, PasswordField } from '@/components/Field'
import { ImageField } from '@/components/ImageField'
import { Picture } from '@/components/Picture'
import { useToast } from '@/components/Toast'
import b from '@/components/ui.module.css'
import { useAuth } from '@/features/auth/AuthProvider'
import { updatePassword } from '@/features/auth/api'
import { fieldErrors } from '@/features/auth/schemas'
import { clearAvatar, setAvatar } from '@/features/images/api'
import { workspaceInitials } from '@/features/workspaces/avatar'
import { useAccount } from '@/features/workspaces/hooks'
import type { Profile } from '@/features/workspaces/api'
import { friendlyError } from '@/lib/errors'
import { useTheme, type ThemePreference } from '@/lib/theme'
import { updateOwnName, verifyPassword } from './api'
import s from './profile.module.css'
import { changePasswordSchema, nameSchema, passwordChecks, passwordStrength } from './schemas'

const THEMES: { id: ThemePreference; label: string }[] = [
  { id: 'system', label: 'Automático' },
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Escuro' },
]

function NameCard({ profile }: { profile: Profile }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [name, setName] = useState(profile.full_name)
  const [error, setError] = useState('')
  const changed = name.trim() !== profile.full_name
  const save = useMutation({
    mutationFn: (v: string) => updateOwnName(profile.id, v),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['account'] }),
  })

  async function submit(e: FormEvent) {
    e.preventDefault()
    const r = nameSchema.safeParse({ name })
    if (!r.success) {
      setError(r.error.issues[0]?.message ?? 'Nome inválido.')
      return
    }
    setError('')
    try {
      await save.mutateAsync(r.data.name)
      toast.show('Nome atualizado.')
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  return (
    <form
      className={s.card}
      onSubmit={(e) => void submit(e)}
      noValidate
      aria-labelledby="dados-title"
    >
      <h2 id="dados-title" className={s.h2}>
        Dados
      </h2>
      <ImageField
        title="Sua foto"
        help="Aparece no menu e na lista da equipe. PNG, JPG ou WebP; é recortada em quadrado."
        hasImage={Boolean(profile.avatar_path)}
        preview={
          <Picture path={profile.avatar_path} initials={workspaceInitials(profile.full_name)} />
        }
        onUpload={async (image) => {
          await setAvatar(profile.id, image, profile.avatar_path)
          await qc.invalidateQueries({ queryKey: ['account'] })
          toast.show('Foto atualizada.')
        }}
        onRemove={async () => {
          await clearAvatar(profile.id, profile.avatar_path)
          await qc.invalidateQueries({ queryKey: ['account'] })
          toast.show('Foto removida.')
        }}
      />
      <Field
        label="Nome"
        value={name}
        maxLength={120}
        error={error}
        autoComplete="name"
        onChange={(e) => setName(e.target.value)}
      />
      <Field
        label="E-mail de acesso"
        value={profile.email}
        readOnly
        help="Só o administrador altera o e-mail, no painel do Supabase."
      />
      <div className={s.foot}>
        <Button type="submit" loading={save.isPending} disabled={!changed}>
          Salvar nome
        </Button>
      </div>
    </form>
  )
}

type PasswordErrors = Partial<Record<'current' | 'password' | 'confirm', string>>

function PasswordCard({ email }: { email: string }) {
  const toast = useToast()
  const [v, setV] = useState({ current: '', password: '', confirm: '' })
  const [errors, setErrors] = useState<PasswordErrors>({})
  const [busy, setBusy] = useState(false)
  const checks = passwordChecks(v.password)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const r = changePasswordSchema.safeParse(v)
    if (!r.success) {
      setErrors(fieldErrors<'current' | 'password' | 'confirm'>(r.error))
      return
    }
    setErrors({})
    setBusy(true)
    try {
      // Reauthentication: the current password must be right before anything changes.
      if (!(await verifyPassword(email, v.current))) {
        setErrors({ current: 'A senha atual não confere.' })
        return
      }
      await updatePassword(v.password)
      setV({ current: '', password: '', confirm: '' })
      toast.show('Senha atualizada.')
    } catch (err) {
      setErrors({ password: friendlyError(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className={s.card}
      onSubmit={(e) => void submit(e)}
      noValidate
      aria-labelledby="senha-title"
    >
      <h2 id="senha-title" className={s.h2}>
        Alterar senha
      </h2>
      <PasswordField
        label="Senha atual"
        value={v.current}
        autoComplete="current-password"
        error={errors.current}
        onChange={(e) => setV({ ...v, current: e.target.value })}
      />
      <PasswordField
        label="Nova senha"
        value={v.password}
        autoComplete="new-password"
        error={errors.password}
        onChange={(e) => setV({ ...v, password: e.target.value })}
      />
      {v.password !== '' && (
        <div>
          <p className={s.help} aria-live="polite">
            Força: {passwordStrength(v.password)}
          </p>
          <ul className={s.checks}>
            {checks.map((c) => (
              <li key={c.label} className={c.ok ? s.ok : undefined}>
                {c.ok ? '✓' : '○'} {c.label}
              </li>
            ))}
          </ul>
        </div>
      )}
      <PasswordField
        label="Repita a nova senha"
        value={v.confirm}
        autoComplete="new-password"
        error={errors.confirm}
        onChange={(e) => setV({ ...v, confirm: e.target.value })}
      />
      <div className={s.foot}>
        <Button type="submit" loading={busy}>
          Atualizar senha
        </Button>
      </div>
    </form>
  )
}

function SessionsCard() {
  const { signOut } = useAuth()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  async function out() {
    setBusy(true)
    try {
      await signOut('global')
    } catch (err) {
      toast.show(friendlyError(err))
      setBusy(false)
    }
  }
  return (
    <section className={s.card} aria-labelledby="sessoes-title">
      <h2 id="sessoes-title" className={s.h2}>
        Sessões
      </h2>
      <p className={s.help}>
        Encerra o acesso em todos os aparelhos e navegadores, inclusive este. Depois você entra de
        novo com e-mail e senha.
      </p>
      <div>
        <Button variant="secondary" loading={busy} onClick={() => void out()}>
          Sair em todos os dispositivos
        </Button>
      </div>
    </section>
  )
}

function AppearanceCard() {
  const { theme, setTheme } = useTheme()
  return (
    <section className={s.card} aria-labelledby="aparencia-title">
      <h2 id="aparencia-title" className={s.h2}>
        Aparência
      </h2>
      <p className={s.help}>
        Vale só para você, neste navegador. “Automático” segue o tema do seu sistema.
      </p>
      <div className={s.themes} role="radiogroup" aria-label="Tema">
        {THEMES.map((t) => (
          <Button
            key={t.id}
            variant={theme === t.id ? 'primary' : 'secondary'}
            role="radio"
            aria-checked={theme === t.id}
            onClick={() => setTheme(t.id)}
          >
            {t.label}
          </Button>
        ))}
      </div>
    </section>
  )
}

export function ProfilePage() {
  const account = useAccount()
  const profile = account.data?.profile
  return (
    <>
      <PageHeader
        eyebrow="Conta"
        title="Meu perfil"
        subtitle="Seus dados e a segurança da sua conta"
      />
      <div className={s.grid}>
        {account.isError ? (
          <p className={b.error} role="alert">
            {friendlyError(account.error)}
          </p>
        ) : !profile ? (
          <p role="status">Carregando…</p>
        ) : (
          <>
            <NameCard key={profile.full_name} profile={profile} />
            <PasswordCard email={profile.email} />
            <SessionsCard />
          </>
        )}
        <AppearanceCard />
      </div>
    </>
  )
}
