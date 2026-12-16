import { Tabs as Tab } from 'radix-ui'
import type { ComponentPropsWithRef as Props, ReactNode } from 'react'
import { Inline, cx, type Box } from './layout'
import { Button } from './actions'
export type TabItem = { value: string; label: ReactNode; content?: ReactNode; disabled?: boolean }
export function Tabs({
  items,
  label = 'Sections',
  ...p
}: Props<typeof Tab.Root> & { items: TabItem[]; label?: string }) {
  return (
    <Tab.Root defaultValue={items[0]?.value} {...p} className={cx('tl-tabs', p.className)}>
      <Tab.List aria-label={label}>
        {items.map((item) => (
          <Tab.Trigger key={item.value} value={item.value} disabled={item.disabled}>
            {item.label}
          </Tab.Trigger>
        ))}
      </Tab.List>
      {items.map((item) => (
        <Tab.Content key={item.value} value={item.value}>
          {item.content}
        </Tab.Content>
      ))}
    </Tab.Root>
  )
}
type NavProps = Props<'nav'> & {
  items: { label: ReactNode; href: string; icon?: ReactNode }[]
  active?: string
}
export function SideNav({ items, active, ...p }: NavProps) {
  return (
    <nav aria-label="Main" {...p} className={cx('tl-nav', p.className)}>
      {items.map((item) => (
        <a
          key={item.href}
          aria-current={item.href === active ? 'page' : undefined}
          href={item.href}
        >
          {item.icon}
          {item.label}
        </a>
      ))}
    </nav>
  )
}
export function Breadcrumbs(p: NavProps) {
  return <SideNav aria-label="Breadcrumbs" {...p} className={cx('tl-crumbs', p.className)} />
}
export function Pagination({
  onPrevious,
  onNext,
  page,
  ...p
}: Box & { onPrevious?: () => void; onNext?: () => void; page: number }) {
  return (
    <Inline {...p}>
      <Button size="sm" variant="secondary" disabled={!onPrevious} onClick={onPrevious}>
        Previous
      </Button>
      Page {page}
      <Button size="sm" variant="secondary" disabled={!onNext} onClick={onNext}>
        Next
      </Button>
    </Inline>
  )
}
