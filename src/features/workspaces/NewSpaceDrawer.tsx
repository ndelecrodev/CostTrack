import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Info } from 'lucide-react'
import { Button } from '@/components/Button'
import { Drawer } from '@/components/Drawer'
import { Field } from '@/components/Field'
import { useToast } from '@/components/Toast'
import b from '@/components/ui.module.css'
import { friendlyError } from '@/lib/errors'
import { useCreateWorkspace } from './hooks'
import { rememberWorkspace } from './gate'
import s from './spaces.module.css'

const NAME_TAKEN = 'Já existe um espaço com esse nome. Use outro nome.'

interface Props {
  open: boolean
  onClose: () => void
}

export function NewSpaceDrawer({ open, onClose }: Props) {
  const navigate = useNavigate()
  const toast = useToast()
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
      toast.show('Espaço criado.')
      navigate(`/e/${id}`)
    } catch (err) {
      setError(friendlyError(err, { '23505': NAME_TAKEN }))
    }
  }

  return (
    <Drawer open={open} title="Novo espaço de trabalho" onClose={onClose} confirmDiscard>
      {(close) => (
        <form onSubmit={onSubmit} noValidate className={s.drawerForm}>
          <p className={s.muted}>
            Um espaço reúne a equipe, os projetos e os custos de uma empresa ou negócio.
          </p>
          <Field
            label="Nome do espaço *"
            required
            maxLength={80}
            placeholder="Ex.: Minha empresa"
            help="Use o nome que a equipe reconhece. Você pode mudar depois."
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={nameError}
          />
          <div className={b.field}>
            <label className={b.label} htmlFor="space-desc">
              Descrição (opcional)
            </label>
            <textarea
              id="space-desc"
              rows={3}
              maxLength={300}
              className={`${b.control} ${s.textarea}`}
              placeholder="Ex.: Estúdio de design e produto"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <span className={`${b.help} ${s.counter}`}>{description.length} / 300</span>
          </div>

          <section className={s.whatBox} aria-labelledby="space-what">
            <h2 id="space-what" className={s.whatTitle}>
              O que acontece ao criar
            </h2>
            <ul className={s.whatList}>
              <li>
                <Check size={18} aria-hidden="true" className={s.ok} />
                <span>
                  Você vira <strong>administrador</strong> do espaço.
                </span>
              </li>
              <li>
                <Check size={18} aria-hidden="true" className={s.ok} />
                Criamos 6 categorias padrão: Pessoas, Infra e cloud, Licenças e SaaS, Marketing,
                Impostos e taxas, Outros.
              </li>
              <li>
                <Check size={18} aria-hidden="true" className={s.ok} />
                Regras iniciais: aprovação acima de R$ 5.000,00, alerta de orçamento em 70% e dólar
                a R$ 5,54. Ajuste em Configurações.
              </li>
              <li>
                <Info size={18} aria-hidden="true" className={s.info} />
                Ninguém mais vê este espaço até você adicionar a equipe.
              </li>
            </ul>
          </section>

          {error && (
            <p role="alert" className={b.error}>
              {error}
            </p>
          )}
          <div className={s.drawerFoot}>
            <Button variant="secondary" onClick={close}>
              Cancelar
            </Button>
            <Button type="submit" loading={create.isPending}>
              Criar espaço
            </Button>
          </div>
        </form>
      )}
    </Drawer>
  )
}
