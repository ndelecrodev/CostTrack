import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Copy, LogOut } from 'lucide-react'
import { PRODUCT_NAME } from '@/config'
import { BrandMark } from '@/components/BrandMark'
import { Button } from '@/components/Button'
import { Field } from '@/components/Field'
import { useToast } from '@/components/Toast'
import { friendlyError } from '@/lib/errors'
import { useAuth } from '@/features/auth/AuthProvider'
import { useAccount, useCreateWorkspace } from './hooks'
import { rememberWorkspace, type Gate } from './gate'
import s from './first-access.module.css'

type Variant = Exclude<Gate, 'ok'>

const NAME_TAKEN = 'Já existe um espaço com esse nome. Use outro nome.'

function CreateFirstSpace() {
  const navigate = useNavigate()
  const create = useCreateWorkspace()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [nameError, setNameError] = useState('')
  const [error, setError] = useState('')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (name.trim() === '') {
      setNameError('Informe o nome do espaço.')
      return
    }
    setNameError('')
    try {
      const id = await create.mutateAsync({ name: name.trim(), description: description.trim() })
      rememberWorkspace(id)
      navigate(`/e/${id}`, { replace: true })
    } catch (err) {
      setError(friendlyError(err, { '23505': NAME_TAKEN }))
    }
  }

  return (
    <section className={s.card} aria-labelledby="h-own">
      <span className={`${s.tag} ${s.tagInfo}`}>Primeiro acesso do proprietário</span>
      <div className={s.head}>
        <h1 id="h-own" className={s.title}>
          Bem-vindo ao {PRODUCT_NAME}
        </h1>
        <p className={s.lead}>
          Vamos criar o seu primeiro <strong>espaço de trabalho</strong>: o lugar onde ficam a
          equipe, os projetos e os custos de uma empresa ou negócio. Depois você pode criar quantos
          espaços quiser.
        </p>
      </div>
      <ol aria-label="Etapas" className={s.steps}>
        <li className={s.stepOn}>
          <span className={s.stepNum}>1</span>Criar o espaço
        </li>
        <li className={s.stepOff}>
          <span className={s.stepNum}>2</span>Cadastrar projetos
        </li>
        <li className={s.stepOff}>
          <span className={s.stepNum}>3</span>Adicionar a equipe
        </li>
      </ol>
      <form onSubmit={onSubmit} noValidate className={s.form}>
        <Field
          label="Nome do espaço *"
          required
          maxLength={80}
          placeholder="Ex.: Minha empresa"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={nameError}
        />
        <Field
          label="Descrição (opcional)"
          maxLength={300}
          placeholder="Ex.: Consultoria e projetos"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        {error && (
          <p role="alert" className={s.error}>
            {error}
          </p>
        )}
        <Button type="submit" size="lg" loading={create.isPending}>
          Criar espaço e começar
        </Button>
      </form>
      <p className={s.note}>
        Você será o administrador. Criamos 6 categorias padrão e regras iniciais que você pode
        ajustar depois.
      </p>
    </section>
  )
}

function NoSpace({ blocked }: { blocked: boolean }) {
  const { signOut } = useAuth()
  const account = useAccount()
  const toast = useToast()
  const email = account.data?.profile.email ?? ''

  async function copy() {
    try {
      await navigator.clipboard.writeText(email)
      toast.show('E-mail copiado.')
    } catch {
      toast.show('Não foi possível copiar. Selecione o e-mail e copie manualmente.')
    }
  }

  if (blocked) {
    return (
      <section className={s.card} aria-labelledby="h-blocked">
        <span className={`${s.tag} ${s.tagWarn}`}>Conta bloqueada</span>
        <div className={s.head}>
          <h1 id="h-blocked" className={s.title}>
            Acesso suspenso
          </h1>
          <p className={s.lead}>Fale com o proprietário da plataforma para liberar a sua conta.</p>
        </div>
        <Button variant="secondary" size="lg" onClick={() => void signOut()}>
          Sair da conta
        </Button>
      </section>
    )
  }

  return (
    <section className={s.card} aria-labelledby="h-mem">
      <span className={`${s.tag} ${s.tagWarn}`}>Conta sem espaço</span>
      <div className={s.head}>
        <h1 id="h-mem" className={s.title}>
          Você ainda não está em nenhum espaço
        </h1>
        <p className={s.lead}>
          Sua conta existe, mas ninguém adicionou você a um espaço de trabalho. Peça a quem
          administra o espaço para adicionar este e-mail:
        </p>
      </div>
      <div className={s.copyRow}>
        <span className={s.copyText}>{email}</span>
        <Button variant="secondary" onClick={() => void copy()} disabled={email === ''}>
          <Copy size={16} aria-hidden="true" />
          Copiar
        </Button>
      </div>
      <div className={s.actions}>
        <Button size="lg" loading={account.isFetching} onClick={() => void account.refetch()}>
          Já fui adicionado, verificar de novo
        </Button>
        <Button variant="secondary" size="lg" onClick={() => void signOut()}>
          Sair da conta
        </Button>
      </div>
    </section>
  )
}

export function FirstAccessPage({ variant }: { variant: Variant }) {
  const { signOut } = useAuth()
  return (
    <div className={s.page}>
      <header className={s.top}>
        <span className={s.brand}>
          <span className={s.brandMark} aria-hidden="true">
            <BrandMark size={26} />
          </span>
          {PRODUCT_NAME}
        </span>
        <Button variant="ghost" onClick={() => void signOut()}>
          <LogOut size={18} aria-hidden="true" />
          Sair
        </Button>
      </header>
      <main className={s.main}>
        {variant === 'owner-first' ? (
          <CreateFirstSpace />
        ) : (
          <NoSpace blocked={variant === 'blocked'} />
        )}
      </main>
    </div>
  )
}
