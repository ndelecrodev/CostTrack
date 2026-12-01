import s from './ui.module.css'

export type ExpenseStatus = 'pago' | 'a_pagar' | 'atrasado' | 'em_aprovacao' | 'recusado'

const MAP: Record<ExpenseStatus, { label: string; cls: string }> = {
  pago: { label: 'Pago', cls: s.chip_ok ?? '' },
  a_pagar: { label: 'A pagar', cls: s.chip_warn ?? '' },
  atrasado: { label: 'Atrasado', cls: s.chip_err ?? '' },
  em_aprovacao: { label: 'Em aprovação', cls: s.chip_info ?? '' },
  recusado: { label: 'Recusado', cls: s.chip_err ?? '' },
}

export function StatusChip({ status, label: custom }: { status: ExpenseStatus; label?: string }) {
  const { label, cls } = MAP[status]
  return (
    <span className={`${s.chip} ${cls}`}>
      <span className={s.dot} aria-hidden="true" />
      {custom ?? label}
    </span>
  )
}
