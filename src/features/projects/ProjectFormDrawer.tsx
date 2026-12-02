import Decimal from 'decimal.js'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/Button'
import { Drawer, useDrawerClose } from '@/components/Drawer'
import { Field } from '@/components/Field'
import { Skeleton } from '@/components/Skeleton'
import { Dialog } from '@/components/Dialog'
import { useToast } from '@/components/Toast'
import b from '@/components/ui.module.css'
import { friendlyError } from '@/lib/errors'
import { formatBRL, formatInputMoney, parseBRL } from '@/lib/money'
import { useLookups } from '@/features/expenses/hooks'
import type { Lookups } from '@/features/expenses/api'
import type { ProjectDetail } from './api'
import { budgetSummary, validateProject, type ProjectErrors, type ProjectFormValues } from './form'
import { useProject, useSaveProject } from './hooks'
import s from './projects.module.css'

interface Props {
  ws: string
  /** Present when editing. */
  projectId?: string
  onClose: () => void
  onSaved: (id: string) => void
}

function initialValues(
  detail: ProjectDetail | null,
  categories: Lookups['categories'],
): ProjectFormValues {
  const p = detail?.project
  const budgets = detail?.budgets ?? {}
  return {
    name: p?.name ?? '',
    description: p?.description ?? '',
    archived: p?.archived ?? false,
    startDate: p?.startDate ?? '',
    endDate: p?.endDate ?? '',
    budget: p ? formatInputMoney(p.budget) : '',
    categories: Object.fromEntries(
      categories.map((c) => [
        c.id,
        budgets[c.id] !== undefined ? formatInputMoney(budgets[c.id]) : '',
      ]),
    ),
  }
}

/** Loads categories (and the project when editing), then mounts the form with its initial values. */
export function ProjectFormDrawer({ ws, projectId, onClose, onSaved }: Props) {
  const isEdit = Boolean(projectId)
  const lookups = useLookups(ws)
  const project = useProject(ws, projectId)
  const title = isEdit ? 'Editar projeto' : 'Novo projeto'

  let content: ReactNode
  if (lookups.isError || project.isError) {
    content = (
      <p role="alert" className={b.error}>
        Não foi possível carregar os dados do projeto. Feche e tente de novo.
      </p>
    )
  } else if (isEdit && project.isSuccess && project.data === null) {
    content = (
      <p role="alert" className={b.error}>
        Projeto não encontrado.
      </p>
    )
  } else if (!lookups.data || (isEdit && !project.data)) {
    content = (
      <div
        style={{ display: 'grid', gap: 16 }}
        aria-busy="true"
        role="status"
        aria-label="Carregando"
      >
        <Skeleton height={44} />
        <Skeleton height={44} />
        <Skeleton height={44} />
      </div>
    )
  } else {
    const detail = project.data ?? null
    // Inactive categories only show up when the project already has a budget on them.
    const categories = lookups.data.categories.filter(
      (c) => c.active || (detail && detail.budgets[c.id] !== undefined),
    )
    content = (
      <FormBody
        ws={ws}
        detail={detail}
        categories={categories}
        initial={initialValues(detail, categories)}
        onClose={onClose}
        onSaved={onSaved}
      />
    )
  }

  return (
    <Drawer open title={title} onClose={onClose} confirmDiscard>
      {content}
    </Drawer>
  )
}

interface BodyProps {
  ws: string
  detail: ProjectDetail | null
  categories: Lookups['categories']
  initial: ProjectFormValues
  onClose: () => void
  onSaved: (id: string) => void
}

function FormBody({ ws, detail, categories, initial, onClose, onSaved }: BodyProps) {
  const closeGuarded = useDrawerClose(onClose)
  const toast = useToast()
  const save = useSaveProject(ws)
  const formRef = useRef<HTMLFormElement>(null)
  const [values, setValues] = useState<ProjectFormValues>(initial)
  const [errors, setErrors] = useState<ProjectErrors>({})
  const [formError, setFormError] = useState('')
  const [confirmArchive, setConfirmArchive] = useState(false)
  const isEdit = detail !== null
  const summary = budgetSummary(values)

  function set<K extends keyof ProjectFormValues>(key: K, value: ProjectFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined, sum: undefined }))
  }

  function setCategory(id: string, value: string) {
    setValues((v) => ({ ...v, categories: { ...v.categories, [id]: value } }))
    setErrors((e) => ({ ...e, [`cat:${id}`]: undefined, sum: undefined }))
  }

  /** Puts what is left of the budget into the "Outros" category. */
  function fillOthers() {
    const others = categories.find((c) => c.name.trim().toLowerCase() === 'outros')
    if (!others || !summary.remaining || summary.remaining.lte(0)) return
    const current = parseBRL(values.categories[others.id] ?? '') ?? new Decimal(0)
    setCategory(others.id, formatInputMoney(current.plus(summary.remaining)))
  }

  async function submit(archived: boolean, e?: FormEvent) {
    e?.preventDefault()
    setFormError('')
    const next = { ...values, archived }
    const result = validateProject(next)
    if (!result.ok) {
      setErrors(result.errors)
      requestAnimationFrame(() =>
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      )
      return
    }
    setErrors({})
    try {
      const id = await save.mutateAsync({ id: detail?.project.id ?? null, payload: result.data })
      toast.show(
        archived && !detail?.project.archived
          ? 'Projeto arquivado.'
          : isEdit
            ? 'Alterações salvas.'
            : 'Projeto criado.',
      )
      onSaved(id)
    } catch (err) {
      setConfirmArchive(false)
      setFormError(friendlyError(err))
    }
  }

  const boxInvalid = (k: string) => Boolean(errors[k])
  const hasOthers = categories.some((c) => c.name.trim().toLowerCase() === 'outros')

  return (
    <form
      ref={formRef}
      className={s.form}
      noValidate
      onSubmit={(e) => void submit(values.archived, e)}
    >
      <p className={b.help}>Campos com * são obrigatórios</p>

      <Field
        label="Nome do projeto *"
        maxLength={120}
        value={values.name}
        autoFocus={!isEdit}
        onChange={(e) => set('name', e.target.value)}
        error={errors.name}
      />

      <div className={b.field}>
        <label className={b.label} htmlFor="proj-desc">
          Descrição
        </label>
        <textarea
          id="proj-desc"
          rows={2}
          maxLength={500}
          className={b.control}
          style={{ padding: '12px 14px', resize: 'vertical' }}
          value={values.description}
          onChange={(e) => set('description', e.target.value)}
        />
      </div>

      <div className={s.row2}>
        <Field
          label="Início *"
          type="date"
          value={values.startDate}
          onChange={(e) => set('startDate', e.target.value)}
          error={errors.startDate}
        />
        <Field
          label="Fim *"
          type="date"
          value={values.endDate}
          onChange={(e) => set('endDate', e.target.value)}
          error={errors.endDate}
        />
      </div>

      <div className={b.field}>
        <label className={b.label} htmlFor="proj-budget">
          Orçamento total *
        </label>
        <div className={s.moneyBox} data-invalid={boxInvalid('budget')}>
          <span className={s.prefix} aria-hidden="true">
            R$
          </span>
          <input
            id="proj-budget"
            inputMode="decimal"
            className={s.moneyInput}
            placeholder="0,00"
            value={values.budget}
            aria-invalid={errors.budget ? true : undefined}
            aria-describedby={errors.budget ? 'proj-budget-err' : undefined}
            onChange={(e) => set('budget', e.target.value)}
            onBlur={() => {
              const p = parseBRL(values.budget)
              if (p) set('budget', formatInputMoney(p))
            }}
          />
        </div>
        {errors.budget && (
          <p id="proj-budget-err" role="alert" className={b.error}>
            {errors.budget}
          </p>
        )}
      </div>

      <fieldset className={s.split}>
        <legend className={s.legend}>Distribuir o orçamento por categoria</legend>
        <p className={b.help}>
          Opcional, mas é o que permite ver orçado x realizado por categoria.
        </p>
        {categories.map((c) => (
          <div key={c.id}>
            <div className={s.catRow}>
              <label htmlFor={`cat-${c.id}`}>{c.name}</label>
              <div className={`${s.moneyBox} ${s.catBox}`} data-invalid={boxInvalid(`cat:${c.id}`)}>
                <span className={s.prefix} aria-hidden="true">
                  R$
                </span>
                <input
                  id={`cat-${c.id}`}
                  inputMode="decimal"
                  className={s.moneyInput}
                  placeholder="0,00"
                  value={values.categories[c.id] ?? ''}
                  aria-invalid={errors[`cat:${c.id}`] ? true : undefined}
                  onChange={(e) => setCategory(c.id, e.target.value)}
                  onBlur={() => {
                    const p = parseBRL(values.categories[c.id] ?? '')
                    if (p && p.gt(0)) setCategory(c.id, formatInputMoney(p))
                  }}
                />
              </div>
            </div>
            {errors[`cat:${c.id}`] && (
              <p role="alert" className={b.error}>
                {errors[`cat:${c.id}`]}
              </p>
            )}
          </div>
        ))}

        {summary.total && (
          <div
            role="status"
            className={`${s.sumBox} ${summary.over ? s.sumErr : summary.remaining?.isZero() ? s.sumOk : ''}`}
          >
            <span>
              <strong>
                Soma {formatBRL(summary.sum)} de {formatBRL(summary.total)}.
              </strong>{' '}
              {summary.over
                ? `Passa ${formatBRL(summary.sum.minus(summary.total))} do orçamento.`
                : summary.remaining?.isZero()
                  ? 'Tudo distribuído.'
                  : `Faltam ${formatBRL(summary.remaining)} para distribuir.`}
            </span>
            {hasOthers && summary.remaining?.gt(0) && (
              <button type="button" className={s.linkBtn} onClick={fillOthers}>
                Colocar em “Outros”
              </button>
            )}
          </div>
        )}
        {errors.sum && (
          <p role="alert" className={b.error}>
            {errors.sum}
          </p>
        )}
      </fieldset>

      {formError && (
        <p role="alert" className={b.error}>
          {formError}
        </p>
      )}

      <div className={s.foot}>
        {isEdit && !detail.project.archived ? (
          <Button variant="ghost" className={s.dangerGhost} onClick={() => setConfirmArchive(true)}>
            Arquivar projeto
          </Button>
        ) : isEdit ? (
          <Button variant="secondary" onClick={() => void submit(false)} loading={save.isPending}>
            Reativar projeto
          </Button>
        ) : (
          <span />
        )}
        <span className={s.footRight}>
          <Button variant="secondary" onClick={closeGuarded}>
            Cancelar
          </Button>
          <Button type="submit" loading={save.isPending}>
            {isEdit ? 'Salvar alterações' : 'Criar projeto'}
          </Button>
        </span>
      </div>

      <Dialog
        open={confirmArchive}
        title="Arquivar este projeto?"
        onClose={() => setConfirmArchive(false)}
        onConfirm={() => void submit(true)}
        confirmLabel="Arquivar"
        danger
        loading={save.isPending}
      >
        Ninguém poderá lançar custos nele, e ele sai dos totais. Você pode reativá-lo depois.
      </Dialog>
    </form>
  )
}
