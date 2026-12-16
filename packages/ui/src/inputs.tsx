import {
  cloneElement,
  useId,
  useState,
  type ComponentPropsWithRef as Props,
  type ReactElement,
  type ReactNode,
} from 'react'
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, X } from 'lucide-react'
import { Switch as Toggle } from 'radix-ui'
import { Stack, Inline, cx, type Box } from './layout'
import { Button, IconButton } from './actions'

export type InputProps = Props<'input'>
export function TextInput({ className, ...p }: InputProps) {
  return <input className={cx('tl-input', className)} {...p} />
}
export function SearchInput(p: InputProps) {
  return <TextInput type="search" placeholder="Search…" {...p} />
}
export function NumberInput(p: InputProps) {
  return <TextInput type="number" step="any" {...p} />
}
export function DateTimeInput(p: InputProps) {
  return <TextInput type="datetime-local" {...p} />
}
export function Checkbox({ className, ...p }: InputProps) {
  return <input type="checkbox" className={cx('tl-check', className)} {...p} />
}
export function TextArea({ className, ...p }: Props<'textarea'>) {
  return <textarea rows={3} className={cx('tl-input', className)} {...p} />
}
export function Switch({ className, ...p }: Props<typeof Toggle.Root>) {
  return (
    <Toggle.Root {...p} className={cx('tl-switch', className)}>
      <Toggle.Thumb />
    </Toggle.Root>
  )
}
export function SecretInput({ saved, ...p }: InputProps & { saved?: boolean }) {
  const [show, set] = useState(false)
  return (
    <Inline gap={4} className="tl-nowrap">
      <TextInput
        type={show ? 'text' : 'password'}
        autoComplete="new-password"
        placeholder={saved ? 'Saved — enter new value to replace' : p.placeholder}
        {...p}
      />
      <IconButton
        disabled={p.disabled}
        label={show ? 'Hide value' : 'Reveal value'}
        onClick={() => set(!show)}
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </IconButton>
    </Inline>
  )
}
export function CodeEditor({ language, value, ...p }: Props<'textarea'> & { language?: string }) {
  const text = String(value ?? '')
  let hint = ''
  if (language === 'json' && text) {
    try {
      JSON.parse(text)
      hint = 'Valid JSON'
    } catch {
      hint = 'Invalid JSON'
    }
  }
  return (
    <Stack gap={4}>
      <div className="tl-editor">
        <pre aria-hidden>
          {text
            .split('\n')
            .map((_, i) => i + 1)
            .join('\n')}
        </pre>
        <TextArea
          value={text}
          spellCheck={false}
          wrap="off"
          rows={Math.max(4, text.split('\n').length)}
          {...p}
        />
      </div>
      {hint && <small aria-live="polite">{hint}</small>}
    </Stack>
  )
}
type Chrome = Omit<Box, 'children'> & {
  label: ReactNode
  required?: boolean
  helpText?: ReactNode
  error?: ReactNode
  description?: ReactNode
  children: ReactElement<Record<string, unknown>>
}
export function Field({
  label,
  required,
  helpText,
  error,
  description,
  children,
  id,
  ...p
}: Chrome) {
  const generated = useId()
  const control = id ?? generated
  return (
    <Stack gap={6} {...p}>
      <label className="tl-label" htmlFor={control} id={control + '-label'}>
        {label}
        {required && <span aria-hidden> *</span>}
      </label>
      {cloneElement(children, {
        id: control,
        'aria-labelledby': control + '-label',
        'aria-invalid': !!error,
        'aria-describedby': control + '-help',
      })}
      <div id={control + '-help'} className="tl-hint">
        {description}
        {helpText}
        {error && (
          <div role="alert" className="tl-error">
            {error}
          </div>
        )}
      </div>
    </Stack>
  )
}
export function Fieldset({ legend, children, ...p }: Props<'fieldset'> & { legend: ReactNode }) {
  return (
    <fieldset {...p} className={cx('tl-fieldset', p.className)}>
      <legend>{legend}</legend>
      {children}
    </fieldset>
  )
}
export function RepeatableList<T>({
  items,
  onItemsChange,
  create,
  renderRow,
  disabled,
  addLabel = 'Add',
  ...p
}: Omit<Box, 'children'> & {
  items: T[]
  onItemsChange: (next: T[]) => void
  create: () => T
  renderRow: (value: T, index: number, update: (v: T) => void) => ReactNode
  disabled?: boolean
  addLabel?: string
}) {
  function move(i: number, delta: number) {
    const next = [...items]
    next.splice(i + delta, 0, ...next.splice(i, 1))
    onItemsChange(next)
  }
  return (
    <Stack gap={10} {...p}>
      {items.map((item, i) => (
        <Stack key={i} gap={4} className="tl-row">
          {renderRow(item, i, (v) => onItemsChange(items.map((x, j) => (j === i ? v : x))))}
          {!disabled && (
            <Inline gap={2}>
              <IconButton
                size="sm"
                label={'Move row ' + (i + 1) + ' up'}
                disabled={!i}
                onClick={() => move(i, -1)}
              >
                <ArrowUp size={14} />
              </IconButton>
              <IconButton
                size="sm"
                label={'Move row ' + (i + 1) + ' down'}
                disabled={i === items.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown size={14} />
              </IconButton>
              <IconButton
                size="sm"
                label={'Remove row ' + (i + 1)}
                onClick={() => onItemsChange(items.filter((_, j) => i !== j))}
              >
                <X size={14} />
              </IconButton>
            </Inline>
          )}
        </Stack>
      ))}
      {!disabled && (
        <Button
          size="sm"
          variant="secondary"
          iconLeft={<Plus size={14} />}
          onClick={() => onItemsChange([...items, create()])}
        >
          {addLabel}
        </Button>
      )}
    </Stack>
  )
}
