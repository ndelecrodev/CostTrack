import { useState, type FormEvent } from 'react'
import { Info } from 'lucide-react'
import { Button } from '@/components/Button'
import { Drawer } from '@/components/Drawer'
import { Field, Select } from '@/components/Field'
import { useToast } from '@/components/Toast'
import b from '@/components/ui.module.css'
import { friendlyError } from '@/lib/errors'
import { emailSchema } from '@/features/auth/schemas'
import type { MemberRole } from './api'
import { useAddMember } from './hooks'
import { ROLE_OPTION_LABEL } from './labels'
import s from './team.module.css'

const STEPS: [string, string][] = [
  [
    'No Supabase, crie o usuário',
    'Abra Authentication › Users › Add user. Informe e-mail e uma senha provisória e marque “Auto confirm user”.',
  ],
  [
    'Envie o e-mail e a senha à pessoa',
    'Combine um canal seguro. Peça que ela troque a senha em Meu perfil no primeiro acesso.',
  ],
  [
    'Adicione a pessoa aqui',
    'Informe o e-mail abaixo e escolha o perfil dela neste espaço. A conta é liberada na hora e a pessoa passa a ver só os dados deste espaço.',
  ],
  [
    'Confirme na lista da Equipe',
    'Ela aparece como “Convidado” até o primeiro login e vira “Ativo” depois.',
  ],
]

export function AddMemberDrawer({
  ws,
  wsName,
  onClose,
}: {
  ws: string
  wsName: string
  onClose: () => void
}) {
  const toast = useToast()
  const add = useAddMember(ws)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<MemberRole>('leitor')
  const [emailError, setEmailError] = useState('')
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    const parsed = emailSchema.safeParse(email)
    if (!parsed.success) {
      setEmailError('Informe um e-mail válido.')
      return
    }
    setEmailError('')
    try {
      await add.mutateAsync({ email: parsed.data, role })
      toast.show(`${parsed.data} foi adicionada a ${wsName}.`)
      onClose()
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  return (
    <Drawer open title="Adicionar pessoa ao espaço" onClose={onClose} confirmDiscard>
      {(close) => (
        <form onSubmit={submit} noValidate className={s.form}>
          <p className={b.help}>
            O app não cria senhas. A conta nasce no Supabase; aqui você define o perfil dela em{' '}
            {wsName}.
          </p>
          <ol className={s.steps}>
            {STEPS.map(([title, text], i) => (
              <li key={title}>
                <span className={s.stepNum} aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <div className={s.stepTitle}>{title}</div>
                  <div className={s.stepText}>{text}</div>
                </div>
              </li>
            ))}
          </ol>
          <div role="note" className={s.hint}>
            <Info size={18} aria-hidden="true" />
            <span>
              O perfil vale <strong>só neste espaço</strong>: a mesma pessoa pode ser leitora aqui e
              gestora em outro. Quem tem conta mas não participa de nenhum espaço não vê nenhum
              dado. Para tirar o acesso, remova a pessoa do espaço.
            </span>
          </div>

          <div className={s.formBlock}>
            <h2 className={s.stepTitle}>Adicionar quem já tem conta</h2>
            <Field
              label="E-mail da conta"
              type="email"
              placeholder="pessoa@empresa.com"
              autoComplete="off"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setEmailError('')
              }}
              error={emailError}
            />
            <Select
              label="Perfil"
              value={role}
              onChange={(e) => setRole(e.target.value as MemberRole)}
            >
              {(['leitor', 'gestor', 'admin'] as const).map((r) => (
                <option key={r} value={r}>
                  {ROLE_OPTION_LABEL[r]}
                </option>
              ))}
            </Select>
          </div>

          {error && (
            <p role="alert" className={b.error}>
              {error}
            </p>
          )}
          <div className={s.formFoot}>
            <Button variant="secondary" onClick={close}>
              Cancelar
            </Button>
            <Button type="submit" loading={add.isPending}>
              Adicionar ao espaço
            </Button>
          </div>
        </form>
      )}
    </Drawer>
  )
}
