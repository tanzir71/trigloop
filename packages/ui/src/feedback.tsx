import { useState, type ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'
import { cx, Stack, type Box } from './layout'
export function Spinner(p: Box) {
  return (
    <div role="status" {...p}>
      <LoaderCircle aria-hidden size={18} className="tl-spin" />
      <span className="sr-only">Loading</span>
    </div>
  )
}
export function Skeleton(p: Box) {
  return <div aria-hidden {...p} className={cx('tl-skeleton', p.className)} />
}
export function Alert({
  tone = 'info',
  ...p
}: Box & { tone?: 'info' | 'success' | 'warning' | 'danger' }) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      {...p}
      className={cx('tl-alert', tone, p.className)}
    />
  )
}
export function EmptyState({
  title,
  body,
  action,
  icon,
  ...p
}: Omit<Box, 'title'> & {
  title: ReactNode
  body?: ReactNode
  action?: ReactNode
  icon?: ReactNode
}) {
  return (
    <Stack {...p} className={cx('tl-empty', p.className)}>
      {icon}
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {action}
    </Stack>
  )
}
export function ErrorState({ error, ...p }: Box & { error: unknown }) {
  return (
    <Alert tone="danger" {...p}>
      {error instanceof Error ? error.message : String(error)}
    </Alert>
  )
}
export function Toast(p: Box) {
  return <div role="status" {...p} className={cx('tl-toast', p.className)} />
}
export function useToast() {
  const [message, set] = useState('')
  return {
    toast: (value: string) => {
      set(value)
      setTimeout(() => set((m) => (m === value ? '' : m)), 3500)
    },
    toaster: message ? <Toast>{message}</Toast> : null,
  }
}
