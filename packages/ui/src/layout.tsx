import type { ComponentPropsWithRef as Props, ReactNode } from 'react'
export const cx = (...classes: (string | false | undefined)[]) => classes.filter(Boolean).join(' ')
export type Box = Props<'div'>
export function Stack({
  gap = 16,
  direction = 'column',
  className,
  style,
  ...p
}: Box & { gap?: number; direction?: 'row' | 'column' }) {
  return (
    <div
      className={cx('tl-stack', className)}
      style={{ gap, flexDirection: direction, ...style }}
      {...p}
    />
  )
}
export function Inline({ className, ...p }: Box & { gap?: number }) {
  return <Stack direction="row" gap={8} className={cx('tl-inline', className)} {...p} />
}
export function Grid({ min = 260, style, className, ...p }: Box & { min?: number }) {
  return (
    <div
      className={cx('tl-grid', className)}
      style={{
        gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,' + min + 'px),1fr))',
        ...style,
      }}
      {...p}
    />
  )
}
function box(cls: string) {
  return function Container({ className, ...p }: Box) {
    return <div className={cx(cls, className)} {...p} />
  }
}
export const Card = box('tl-card'),
  CardHeader = box('tl-card-header'),
  CardBody = box('tl-card-body'),
  CardFooter = box('tl-card-footer'),
  SplitPane = box('tl-split'),
  ButtonGroup = box('tl-button-group'),
  Stepper = box('tl-stepper')
export function Divider({ className, ...p }: Props<'hr'>) {
  return <hr className={cx('tl-rule', className)} {...p} />
}
type Heading = Omit<Box, 'title'> & {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
}
export function PageHeader({ title, description, actions, ...p }: Heading) {
  return (
    <Inline {...p} className={cx('tl-between', p.className)}>
      <Stack gap={6}>
        <h1>{title}</h1>
        {description && <p className="tl-muted">{description}</p>}
      </Stack>
      {actions}
    </Inline>
  )
}
export function Section({ title, description, actions, children, ...p }: Heading) {
  return (
    <Stack {...p}>
      <Inline className="tl-between">
        <h2>{title}</h2>
        {actions}
      </Inline>
      {description && <p className="tl-muted">{description}</p>}
      {children}
    </Stack>
  )
}
export function Shell({ sidebar, children, ...p }: Box & { sidebar: ReactNode }) {
  return (
    <div {...p} className={cx('tl-shell', p.className)}>
      <aside>{sidebar}</aside>
      <main>{children}</main>
    </div>
  )
}
