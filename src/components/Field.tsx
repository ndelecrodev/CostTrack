import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react'
import s from './ui.module.css'

interface FieldShellProps {
  label: string
  help?: string
  error?: string
  id: string
  children: ReactNode
}

function FieldShell({ label, help, error, id, children }: FieldShellProps) {
  return (
    <div className={s.field}>
      <label className={s.label} htmlFor={id}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-err`} className={s.error} role="alert">
          {error}
        </p>
      ) : help ? (
        <p id={`${id}-help`} className={s.help}>
          {help}
        </p>
      ) : null}
    </div>
  )
}

function describedBy(id: string, help?: string, error?: string): string | undefined {
  if (error) return `${id}-err`
  if (help) return `${id}-help`
  return undefined
}

export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  help?: string
  error?: string
}

export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, help, error, id: idProp, ...rest },
  ref,
) {
  const auto = useId()
  const id = idProp ?? auto
  return (
    <FieldShell label={label} help={help} error={error} id={id}>
      <input
        {...rest}
        ref={ref}
        id={id}
        className={s.control}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, help, error)}
      />
    </FieldShell>
  )
})

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string
  help?: string
  error?: string
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, help, error, id: idProp, children, ...rest },
  ref,
) {
  const auto = useId()
  const id = idProp ?? auto
  return (
    <FieldShell label={label} help={help} error={error} id={id}>
      <select
        {...rest}
        ref={ref}
        id={id}
        className={s.control}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, help, error)}
      >
        {children}
      </select>
    </FieldShell>
  )
})

export function Checkbox({
  label,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className={s.check}>
      <input type="checkbox" {...rest} />
      {label}
    </label>
  )
}
