import { Eye, EyeOff } from 'lucide-react'
import {
  forwardRef,
  useId,
  useState,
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

/** A label written "Nome *" marks a required field; the asterisk gets its own colour. */
export function splitRequired(label: string): { text: string; required: boolean } {
  const m = /^(.*\S)\s*\*$/.exec(label)
  return m ? { text: m[1] ?? label, required: true } : { text: label, required: false }
}

function FieldShell({ label, help, error, id, children }: FieldShellProps) {
  const { text, required } = splitRequired(label)
  return (
    <div className={s.field}>
      <label className={s.label} htmlFor={id}>
        {text}
        {required && (
          <>
            {' '}
            <span className={s.required} aria-hidden="true">
              *
            </span>
          </>
        )}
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
  /** 48px control with 16px text (login and recovery screens). */
  large?: boolean
}

export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, help, error, large, id: idProp, ...rest },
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
        className={`${s.control} ${large ? s.controlLg : ''}`}
        aria-invalid={error ? true : undefined}
        aria-required={splitRequired(label).required || undefined}
        aria-describedby={describedBy(id, help, error)}
      />
    </FieldShell>
  )
})

/** Password input with a show/hide toggle. */
export const PasswordField = forwardRef<HTMLInputElement, Omit<FieldProps, 'type'>>(
  function PasswordField({ label, help, error, large, id: idProp, ...rest }, ref) {
    const auto = useId()
    const id = idProp ?? auto
    const [shown, setShown] = useState(false)
    return (
      <FieldShell label={label} help={help} error={error} id={id}>
        <div className={s.pwWrap}>
          <input
            {...rest}
            ref={ref}
            id={id}
            type={shown ? 'text' : 'password'}
            className={`${s.control} ${large ? s.controlLg : ''} ${s.pwInput}`}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(id, help, error)}
          />
          <button
            type="button"
            className={s.pwToggle}
            aria-label={shown ? 'Ocultar senha' : 'Mostrar senha'}
            aria-pressed={shown}
            onClick={() => setShown((v) => !v)}
          >
            {shown ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
          </button>
        </div>
      </FieldShell>
    )
  },
)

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
        aria-required={splitRequired(label).required || undefined}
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
