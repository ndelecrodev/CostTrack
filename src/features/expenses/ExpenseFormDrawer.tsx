import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
  type ReactNode,
} from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Paperclip } from 'lucide-react'
import { Button } from '@/components/Button'
import { Drawer } from '@/components/Drawer'
import { Field, Select } from '@/components/Field'
import { Skeleton } from '@/components/Skeleton'
import { useToast } from '@/components/Toast'
import b from '@/components/ui.module.css'
import { friendlyError } from '@/lib/errors'
import { todayISO } from '@/lib/dates'
import { formatBRL, formatInputMoney, parseBRL, parseRate, toBRL, toDecimal } from '@/lib/money'
import type { ExpenseRow, Lookups } from './api'
import {
  emptyForm,
  validateForm,
  type Currency,
  type ExpenseFormValues,
  type FormErrors,
  type Recurrence,
} from './form'
import { useExpense, useSaveExpense, useSaveReceipt } from './hooks'
import { canEdit } from './permissions'
import { RECEIPT_ACCEPT, validateReceipt } from './receipt'
import s from './expenses.module.css'

interface Actor {
  role: 'admin' | 'gestor' | 'leitor'
  userId: string
  archived: boolean
}

interface Props {
  ws: string
  expenseId?: string
  lookups: Lookups | undefined
  lookupsError: boolean
  actor: Actor
  onClose: () => void
}

const draftKey = (ws: string) => `costtrack-draft-expense:${ws}`

function readDraft(ws: string): ExpenseFormValues | null {
  try {
    const raw = sessionStorage.getItem(draftKey(ws))
    return raw ? (JSON.parse(raw) as ExpenseFormValues) : null
  } catch {
    return null
  }
}

function writeDraft(ws: string, v: ExpenseFormValues | null): void {
  try {
    if (v) sessionStorage.setItem(draftKey(ws), JSON.stringify(v))
    else sessionStorage.removeItem(draftKey(ws))
  } catch {
    /* drafts are a convenience only */
  }
}

const isBlank = (v: ExpenseFormValues) =>
  v.description === '' && v.amount === '' && v.vendorName === '' && v.notes === ''

function valuesFromRow(row: ExpenseRow): ExpenseFormValues {
  return {
    description: row.description,
    projectId: row.project_id,
    categoryId: row.category_id,
    vendorName: row.vendor_name ?? '',
    amount: formatInputMoney(row.amount_original),
    currency: row.currency,
    fxRate: row.fx_rate === null ? '' : String(row.fx_rate).replace('.', ','),
    occurredOn: row.occurred_on,
    dueDate: row.due_date ?? '',
    status: row.status === 'pago' ? 'pago' : 'a_pagar',
    recurrence: row.recurrence,
    installments: row.installments_total ? String(row.installments_total) : '',
    notes: row.notes ?? '',
  }
}

/** Loads what the form needs, then mounts the form with its initial values (no setState in effects). */
export function ExpenseFormDrawer({ ws, expenseId, lookups, lookupsError, actor, onClose }: Props) {
  const isEdit = Boolean(expenseId)
  const existing = useExpense(ws, expenseId)
  const row = existing.data ?? null
  const readOnly = isEdit && (row === null || !canEdit(actor, row.created_by))
  const title = !isEdit ? 'Novo lançamento' : readOnly ? 'Lançamento' : 'Editar lançamento'

  let content: ReactNode
  if (isEdit && existing.isSuccess && row === null) {
    content = (
      <p role="alert" className={b.error}>
        Lançamento não encontrado. Ele pode ter sido excluído.
      </p>
    )
  } else if (lookupsError || existing.isError) {
    content = (
      <p role="alert" className={b.error}>
        Não foi possível carregar os dados do formulário. Feche e tente de novo.
      </p>
    )
  } else if (!lookups || (isEdit && !row)) {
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
    content = (
      <FormBody
        ws={ws}
        row={row}
        lookups={lookups}
        readOnly={readOnly}
        initial={row ? valuesFromRow(row) : (readDraft(ws) ?? emptyForm(todayISO()))}
        onClose={onClose}
      />
    )
  }

  return (
    <Drawer open title={title} onClose={onClose}>
      {content}
    </Drawer>
  )
}

interface BodyProps {
  ws: string
  row: ExpenseRow | null
  lookups: Lookups
  readOnly: boolean
  initial: ExpenseFormValues
  onClose: () => void
}

function FormBody({ ws, row, lookups, readOnly, initial, onClose }: BodyProps) {
  const isEdit = row !== null
  const expenseId = row?.id
  const toast = useToast()
  const save = useSaveExpense(ws)
  const saveReceipt = useSaveReceipt(ws)
  const formRef = useRef<HTMLFormElement>(null)
  const descRef = useRef<HTMLInputElement>(null)
  const ids = { vendors: useId(), file: useId() }

  const [values, setValues] = useState<ExpenseFormValues>(initial)
  const [errors, setErrors] = useState<FormErrors>({})
  const [formError, setFormError] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState('')
  const [dragOver, setDragOver] = useState(false)

  // Persist the draft while creating (cleared after saving).
  useEffect(() => {
    if (isEdit) return
    writeDraft(ws, isBlank(values) ? null : values)
  }, [isEdit, values, ws])

  const defaultRate = formatInputMoney(lookups.settings.default_usd_rate)
  const fx = parseRate(values.fxRate)
  const amount = parseBRL(values.amount)
  const brl = amount ? toBRL(amount, values.currency, fx) : null
  const limit = toDecimal(lookups.settings.approval_limit)
  const needsApproval = lookups.settings.approval_required && brl !== null && brl.gt(limit)

  const openProjects = useMemo(
    () => lookups.projects.filter((p) => !p.archived || p.id === values.projectId),
    [lookups, values.projectId],
  )
  const openCategories = useMemo(
    () => lookups.categories.filter((c) => c.active || c.id === values.categoryId),
    [lookups, values.categoryId],
  )

  function set<K extends keyof ExpenseFormValues>(key: K, value: ExpenseFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e))
  }

  function setCurrency(currency: Currency) {
    setValues((v) => ({
      ...v,
      currency,
      fxRate: currency === 'USD' && v.fxRate === '' ? defaultRate : v.fxRate,
    }))
    setErrors((e) => ({ ...e, fxRate: undefined }))
  }

  function pickFile(f: File | null) {
    if (!f) return
    const problem = validateReceipt(f)
    setFileError(problem ?? '')
    setFile(problem ? null : f)
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setDragOver(false)
    pickFile(e.dataTransfer.files[0] ?? null)
  }

  async function submit(andNew: boolean, e?: FormEvent) {
    e?.preventDefault()
    setFormError('')
    const result = validateForm(values)
    if (!result.ok) {
      setErrors(result.errors)
      requestAnimationFrame(() =>
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      )
      return
    }
    setErrors({})
    try {
      const saved = await save.mutateAsync({
        id: expenseId,
        payload: result.data,
        vendors: lookups.vendors,
      })
      if (file) {
        try {
          await saveReceipt.mutateAsync({
            expenseId: saved.id,
            file,
            previousPath: row?.receipt_path ?? null,
          })
        } catch (err) {
          toast.show(`Lançamento salvo, mas o comprovante não foi enviado. ${friendlyError(err)}`)
        }
      }
      if (!isEdit) writeDraft(ws, null)

      if (saved.expansionError) {
        toast.show(
          'Lançamento salvo, mas as repetições não foram criadas. Crie-as de novo pelo lançamento.',
        )
      } else if (saved.status === 'em_aprovacao') {
        toast.show('Lançamento enviado para aprovação.')
      } else {
        toast.show(isEdit ? 'Alterações salvas.' : 'Lançamento salvo.')
      }

      if (andNew && !isEdit) {
        setValues(
          emptyForm(todayISO(), {
            projectId: values.projectId,
            categoryId: values.categoryId,
            currency: values.currency,
            fxRate: values.currency === 'USD' ? values.fxRate : '',
          }),
        )
        setFile(null)
        setFileError('')
        requestAnimationFrame(() => descRef.current?.focus())
      } else {
        onClose()
      }
    } catch (err) {
      setFormError(friendlyError(err))
    }
  }

  return (
    <form ref={formRef} className={s.form} noValidate onSubmit={(e) => void submit(false, e)}>
      {!isEdit && <p className={b.help}>Campos com * são obrigatórios</p>}

      {row?.status === 'recusado' && row.rejection_reason && (
        <div role="note" className={s.rejection}>
          <strong>Pedido recusado:</strong> {row.rejection_reason}
        </div>
      )}

      <fieldset className={s.fieldset} disabled={readOnly || save.isPending}>
        <Field
          ref={descRef}
          label="Descrição *"
          placeholder="Ex.: Assinatura Vercel Pro"
          maxLength={160}
          autoFocus={!isEdit}
          value={values.description}
          onChange={(e) => set('description', e.target.value)}
          error={errors.description}
        />

        <div className={s.row2}>
          <Select
            label="Projeto *"
            value={values.projectId}
            onChange={(e) => set('projectId', e.target.value)}
            error={errors.projectId}
          >
            <option value="">Selecione…</option>
            {openProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          <Select
            label="Categoria *"
            value={values.categoryId}
            onChange={(e) => set('categoryId', e.target.value)}
            error={errors.categoryId}
          >
            <option value="">Selecione…</option>
            {openCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>

        <Field
          label="Fornecedor"
          placeholder="Quem recebe o pagamento"
          list={ids.vendors}
          maxLength={120}
          value={values.vendorName}
          onChange={(e) => set('vendorName', e.target.value)}
          error={errors.vendorName}
        />
        <datalist id={ids.vendors}>
          {lookups.vendors.map((v) => (
            <option key={v.id} value={v.name} />
          ))}
        </datalist>

        <div className={s.row2}>
          <div className={b.field}>
            <label className={b.label} htmlFor="valor">
              Valor *
            </label>
            <div className={s.moneyBox} data-invalid={Boolean(errors.amount)}>
              <span className={s.moneyPrefix} aria-hidden="true">
                {values.currency === 'USD' ? 'US$' : 'R$'}
              </span>
              <input
                id="valor"
                type="text"
                inputMode="decimal"
                className={s.moneyInput}
                placeholder="0,00"
                value={values.amount}
                aria-invalid={errors.amount ? true : undefined}
                aria-describedby={errors.amount ? 'valor-err' : undefined}
                onChange={(e) => set('amount', e.target.value)}
                onBlur={() => {
                  const parsed = parseBRL(values.amount)
                  if (parsed) set('amount', formatInputMoney(parsed))
                }}
              />
            </div>
            {errors.amount && (
              <p id="valor-err" role="alert" className={b.error}>
                {errors.amount}
              </p>
            )}
          </div>
          <Field
            label="Data *"
            type="date"
            value={values.occurredOn}
            onChange={(e) => set('occurredOn', e.target.value)}
            error={errors.occurredOn}
          />
        </div>

        <div className={s.row2}>
          <Select
            label="Moeda"
            value={values.currency}
            onChange={(e) => setCurrency(e.target.value as Currency)}
            disabled={isEdit && values.recurrence !== 'none' && Boolean(row?.installment_number)}
          >
            <option value="BRL">Real (R$)</option>
            <option value="USD">Dólar (US$)</option>
          </Select>
          {!isEdit ? (
            <Select
              label="Repetição"
              value={values.recurrence}
              onChange={(e) => set('recurrence', e.target.value as Recurrence)}
            >
              <option value="none">Não repete</option>
              <option value="monthly">Todo mês</option>
              <option value="yearly">Todo ano</option>
              <option value="installments">Parcelado</option>
            </Select>
          ) : (
            <div className={b.field}>
              <span className={b.label}>Repetição</span>
              <span className={s.conv}>
                {values.recurrence === 'none'
                  ? 'Não repete'
                  : row?.installment_number && row.installments_total
                    ? `Parcela ${row.installment_number} de ${row.installments_total}`
                    : 'Lançamento recorrente'}
              </span>
            </div>
          )}
        </div>

        {values.currency === 'USD' && (
          <div className={s.row2}>
            <Field
              label="Cotação do dia (R$ por US$) *"
              inputMode="decimal"
              placeholder={defaultRate}
              value={values.fxRate}
              onChange={(e) => set('fxRate', e.target.value)}
              error={errors.fxRate}
            />
            <div className={b.field}>
              <span className={b.label}>Valor em reais</span>
              <span className={s.conv} aria-live="polite">
                {brl ? formatBRL(brl) : '—'}
              </span>
            </div>
          </div>
        )}

        {values.recurrence === 'installments' && !isEdit && (
          <Field
            label="Número de parcelas *"
            inputMode="numeric"
            placeholder="Ex.: 12"
            value={values.installments}
            onChange={(e) => set('installments', e.target.value.replace(/\D/g, '').slice(0, 2))}
            error={errors.installments}
          />
        )}
        <p className={b.help}>
          Em dólar, informe a cotação do dia e o app calcula o valor em reais. Com repetição, os
          próximos meses são criados como “A pagar”.
        </p>

        {!isEdit && (
          <div role="radiogroup" aria-labelledby="status-legend" className={b.field}>
            <span id="status-legend" className={s.legend}>
              Status *
            </span>
            <div className={s.seg}>
              {(
                [
                  ['a_pagar', 'A pagar'],
                  ['pago', 'Pago'],
                ] as const
              ).map(([v, label]) => (
                <label key={v} data-on={values.status === v}>
                  <input
                    type="radio"
                    name="status"
                    checked={values.status === v}
                    onChange={() => set('status', v)}
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>
        )}

        {lookups.settings.approval_required && (
          <div role="note" className={s.notice}>
            <CheckCircle2 size={18} aria-hidden="true" />
            <span>
              <strong>
                {needsApproval
                  ? 'Este valor passa por aprovação.'
                  : `Acima de ${formatBRL(lookups.settings.approval_limit)} passa por aprovação.`}
              </strong>{' '}
              Um administrador revisa antes de o custo entrar em “A pagar”. Você acompanha em{' '}
              <Link to={`/e/${ws}/aprovacoes`} style={{ fontWeight: 600 }}>
                Aprovações
              </Link>
              .
            </span>
          </div>
        )}

        <Field
          label="Vencimento"
          type="date"
          help="Aparece como “atrasado” depois dessa data se não for pago."
          value={values.dueDate}
          onChange={(e) => set('dueDate', e.target.value)}
          error={errors.dueDate}
        />

        <div className={b.field}>
          <span className={b.label}>Comprovante</span>
          {isEdit && row?.receipt_path && !file && (
            <div className={s.fileRow}>
              <span>Já existe um comprovante anexado.</span>
              <Link to={`/e/${ws}/lancamentos/${row.id}/comprovante`} style={{ fontWeight: 600 }}>
                Ver
              </Link>
            </div>
          )}
          <label
            htmlFor={ids.file}
            className={s.drop}
            data-over={dragOver}
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
          >
            <Paperclip size={22} aria-hidden="true" color="var(--primary-text)" />
            <span>
              <strong>Escolher arquivo</strong> ou arrastar aqui
            </span>
            <span className={b.help}>PDF, JPG ou PNG até 5 MB</span>
          </label>
          <input
            id={ids.file}
            type="file"
            className={s.fileInput}
            accept={RECEIPT_ACCEPT}
            onChange={(e) => {
              pickFile(e.target.files?.[0] ?? null)
              e.target.value = ''
            }}
          />
          {file && (
            <div className={s.fileRow}>
              <span>{file.name}</span>
              <Button variant="ghost" onClick={() => setFile(null)}>
                Remover
              </Button>
            </div>
          )}
          {fileError && (
            <p role="alert" className={b.error}>
              {fileError}
            </p>
          )}
        </div>

        <div className={b.field}>
          <label className={b.label} htmlFor="obs">
            Observações
          </label>
          <textarea
            id="obs"
            rows={3}
            maxLength={1000}
            className={b.control}
            style={{ padding: '12px 14px', resize: 'vertical' }}
            value={values.notes}
            onChange={(e) => set('notes', e.target.value)}
          />
          {errors.notes && (
            <p role="alert" className={b.error}>
              {errors.notes}
            </p>
          )}
        </div>
      </fieldset>

      {formError && (
        <p role="alert" className={s.formError}>
          {formError}
        </p>
      )}

      <div className={s.formFoot}>
        <Button variant="secondary" onClick={onClose}>
          {readOnly ? 'Fechar' : 'Cancelar'}
        </Button>
        {!readOnly && !isEdit && (
          <Button variant="secondary" disabled={save.isPending} onClick={() => void submit(true)}>
            Salvar e novo
          </Button>
        )}
        {!readOnly && (
          <Button type="submit" loading={save.isPending || saveReceipt.isPending}>
            Salvar
          </Button>
        )}
      </div>
    </form>
  )
}
