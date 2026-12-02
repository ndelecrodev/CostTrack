import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button'
import { Field } from '@/components/Field'
import { Skeleton } from '@/components/Skeleton'
import { Switch } from '@/components/Switch'
import { useToast } from '@/components/Toast'
import b from '@/components/ui.module.css'
import { friendlyError } from '@/lib/errors'
import type { Settings } from './api'
import { usePrefs, useSaveSettings } from './hooks'
import {
  toValues,
  validatePreferences,
  type PreferencesErrors,
  type PreferencesValues,
} from './preferences'
import s from './settings.module.css'

function PreferencesForm({ ws, initial }: { ws: string; initial: Settings }) {
  const save = useSaveSettings(ws)
  const toast = useToast()
  const [v, setV] = useState<PreferencesValues>(() => toValues(initial))
  const [errors, setErrors] = useState<PreferencesErrors>({})
  const [formError, setFormError] = useState('')
  const dirty = JSON.stringify(v) !== JSON.stringify(toValues(initial))

  async function submit(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    const r = validatePreferences(v)
    if (!r.ok) {
      setErrors(r.errors)
      return
    }
    setErrors({})
    try {
      await save.mutateAsync(r.data)
      toast.show('Preferências salvas.')
    } catch (err) {
      setFormError(friendlyError(err))
    }
  }

  return (
    <form className={s.panelBody} onSubmit={(e) => void submit(e)} noValidate>
      <div className={s.rule}>
        <Switch
          label="Exigir aprovação"
          checked={v.approvalRequired}
          onChange={(approvalRequired) => setV({ ...v, approvalRequired })}
        />
        <p className={s.ruleHelp}>
          Lançamentos acima do limite abaixo ficam pendentes até um administrador aprovar. Ninguém
          aprova o próprio pedido.
        </p>
      </div>
      <Field
        label="Aprovar a partir de (R$)"
        inputMode="decimal"
        value={v.limit}
        error={errors.limit}
        disabled={!v.approvalRequired}
        onChange={(e) => setV({ ...v, limit: e.target.value })}
      />
      <Field
        label="Avisar quando o orçamento chegar a (%)"
        inputMode="numeric"
        value={v.alertPct}
        error={errors.alertPct}
        onChange={(e) => setV({ ...v, alertPct: e.target.value })}
      />
      <Field
        label="Cotação padrão do dólar (R$ por US$ 1)"
        inputMode="decimal"
        value={v.usdRate}
        error={errors.usdRate}
        help="Usada ao lançar em dólar. Você pode ajustar em cada lançamento."
        onChange={(e) => setV({ ...v, usdRate: e.target.value })}
      />
      {formError && (
        <p className={b.error} role="alert">
          {formError}
        </p>
      )}
      <div className={s.foot}>
        <Button type="submit" loading={save.isPending} disabled={!dirty}>
          Salvar preferências
        </Button>
      </div>
    </form>
  )
}

export function PreferencesTab({ ws }: { ws: string }) {
  const q = usePrefs(ws)
  return (
    <section className={s.panel} aria-label="Preferências">
      {q.isPending ? (
        <div
          style={{ padding: 24, display: 'grid', gap: 12 }}
          role="status"
          aria-label="Carregando"
        >
          <Skeleton height={44} />
          <Skeleton height={44} />
        </div>
      ) : q.isError ? (
        <div style={{ padding: 24 }} role="alert">
          <p className={b.error}>{friendlyError(q.error)}</p>
          <Button variant="secondary" onClick={() => void q.refetch()}>
            Tentar de novo
          </Button>
        </div>
      ) : (
        <PreferencesForm ws={ws} initial={q.data} />
      )}
    </section>
  )
}
