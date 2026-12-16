import { useState, type ComponentPropsWithRef as Props, type ReactNode } from 'react'
import { Check, Copy, LoaderCircle } from 'lucide-react'
import { DropdownMenu as Menu } from 'radix-ui'
import { cx } from './layout'
export type ButtonProps = Props<'button'> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'inverse' | 'onDark'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  iconLeft?: ReactNode
  iconRight?: ReactNode
}
export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  iconLeft,
  iconRight,
  children,
  className,
  ...p
}: ButtonProps) {
  return (
    <button
      type="button"
      {...p}
      disabled={loading || p.disabled}
      aria-busy={loading}
      className={cx('tl-btn', variant, size, className)}
    >
      {loading ? <LoaderCircle aria-hidden size={16} className="tl-spin" /> : iconLeft}
      {children}
      {iconRight}
    </button>
  )
}
export function IconButton({ label, ...p }: ButtonProps & { label: string }) {
  return <Button variant="ghost" title={label} aria-label={label} {...p} />
}
export function CopyButton({ text, children = 'Copy', ...p }: ButtonProps & { text: string }) {
  const [state, set] = useState('')
  return (
    <Button
      variant="ghost"
      size="sm"
      iconLeft={state === 'Copied' ? <Check size={15} /> : <Copy size={15} />}
      {...p}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          set('Copied')
        } catch {
          set('Copy failed')
        }
        setTimeout(() => set(''), 2000)
      }}
    >
      <span aria-live="polite">{state || children}</span>
    </Button>
  )
}
export function DropdownMenu({
  items,
  children,
  ...p
}: ButtonProps & { items: { label: string; onSelect: () => void; disabled?: boolean }[] }) {
  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <Button variant="secondary" {...p}>
          {children}
        </Button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="tl-floating" sideOffset={6}>
          {items.map((item) => (
            <Menu.Item
              className="tl-option"
              key={item.label}
              onSelect={item.onSelect}
              disabled={item.disabled}
            >
              {item.label}
            </Menu.Item>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}
