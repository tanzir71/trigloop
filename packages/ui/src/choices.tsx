import { useId, useState, useEffect, type ComponentPropsWithRef as Props } from 'react'
import { cx } from './layout'
import { TextInput, type InputProps } from './inputs'
export type Choice = { value: string; label: string; description?: string; disabled?: boolean }
export type ChoiceProps = Props<'select'> & { options: Choice[]; placeholder?: string }
export function Select({ options, placeholder, className, ...p }: ChoiceProps) {
  return (
    <select className={cx('tl-input', className)} {...p}>
      {placeholder && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value} disabled={o.disabled}>
          {o.label}
        </option>
      ))}
    </select>
  )
}
export function MultiSelect(p: ChoiceProps) {
  return <Select multiple {...p} />
}
type ComboProps = Omit<InputProps, 'value' | 'onChange'> & {
  options: Choice[]
  value?: string
  onValueChange: (v: string) => void
  onSearch?: (v: string) => void
  loadOptions?: (search: string) => Promise<Choice[]>
  creatable?: boolean
}
export function Combobox({
  options,
  value,
  onValueChange,
  loadOptions,
  creatable,
  onSearch,
  ...p
}: ComboProps) {
  const id = useId()
  const [search, set] = useState(''),
    [open, toggle] = useState(false),
    [active, focus] = useState(0)
  const [remote, setRemote] = useState<Choice[]>(),
    [status, say] = useState('')
  useEffect(() => {
    if (!loadOptions || !open) return
    let alive = true
    say('Loading…')
    const timer = setTimeout(() => {
      loadOptions(search)
        .then((items) => {
          if (alive) {
            setRemote(items)
            say('')
          }
        })
        .catch(() => {
          if (alive) say('Could not load options')
        })
    }, 200)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [search, loadOptions, open])
  const all = remote ?? options
  const items = (
    onSearch || loadOptions
      ? all
      : all.filter((o) => o.label.toLowerCase().includes(search.toLowerCase()))
  ).filter((o) => !o.disabled)
  if (creatable && search && !items.some((o) => o.value === search))
    items.push({ value: search, label: 'Add “' + search + '”' })
  function choose(o: Choice) {
    onValueChange(o.value)
    set('')
    toggle(false)
    focus(0)
  }
  const index = Math.min(active, items.length - 1)
  return (
    <div className="tl-combo">
      <TextInput
        {...p}
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open && items[index] ? id + index : undefined}
        value={open ? search : (all.find((o) => o.value === value)?.label ?? value ?? '')}
        onClick={() => toggle(true)}
        onFocus={() => toggle(true)}
        onBlur={() => {
          toggle(false)
          set('')
          focus(0)
        }}
        onChange={(e) => {
          set(e.target.value)
          onSearch?.(e.target.value)
          toggle(true)
          focus(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            toggle(false)
            e.stopPropagation()
          }
          if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
            e.preventDefault()
            toggle(true)
            const next = open
              ? Math.max(0, Math.min(items.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1)))
              : 0
            focus(next)
            document.getElementById(id + next)?.scrollIntoView?.({ block: 'nearest' })
          }
          if (e.key === 'Enter' && open && items[index]) {
            e.preventDefault()
            choose(items[index])
          }
        }}
      />
      {open && (
        <div id={id} role="listbox" aria-label="Options" className="tl-floating">
          {status ||
            (!items.length
              ? 'No matches'
              : items.map((o, i) => (
                  <div
                    key={o.value}
                    role="option"
                    aria-selected={index === i}
                    id={id + i}
                    className="tl-option"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(o)}
                  >
                    {o.label}
                    {o.description && <small>{o.description}</small>}
                  </div>
                )))}
        </div>
      )}
    </div>
  )
}
