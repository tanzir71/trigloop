import { Dialog as Modal, Popover as Flyout, Tooltip as Tip } from 'radix-ui'
import { X } from 'lucide-react'
import type { ComponentPropsWithRef as Props, ReactElement, ReactNode } from 'react'
import { cx, Inline } from './layout'
import { Button, IconButton } from './actions'

export type DialogProps = Omit<Props<typeof Modal.Content>, 'title'> & {
  title: ReactNode
  description?: string
  open?: boolean
  onOpenChange?: (v: boolean) => void
  trigger?: ReactElement
}
export function Dialog({
  title,
  description,
  open,
  onOpenChange,
  trigger,
  children,
  className,
  ...p
}: DialogProps) {
  return (
    <Modal.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Modal.Trigger asChild>{trigger}</Modal.Trigger>}
      <Modal.Portal>
        <Modal.Overlay className="tl-overlay" />
        <Modal.Content
          {...p}
          className={cx('tl-dialog', className)}
          {...(!description ? { 'aria-describedby': undefined } : {})}
        >
          <Inline className="tl-between">
            <Modal.Title>{title}</Modal.Title>
            <Modal.Close asChild>
              <IconButton label="Close">
                <X size={18} />
              </IconButton>
            </Modal.Close>
          </Inline>
          {description && <Modal.Description>{description}</Modal.Description>}
          {children}
        </Modal.Content>
      </Modal.Portal>
    </Modal.Root>
  )
}
export function Drawer(p: DialogProps & { inline?: boolean }) {
  if (p.inline)
    return (
      <div className={cx('tl-inline-drawer', p.className)}>
        {p.title}
        {p.children}
      </div>
    )
  const { inline: _inline, ...dialog } = p
  return <Dialog {...dialog} className={cx('tl-drawer', p.className)} />
}
export function ConfirmDialog({
  onConfirm,
  confirmLabel = 'Confirm',
  children,
  ...p
}: DialogProps & { onConfirm: () => void; confirmLabel?: string }) {
  return (
    <Dialog {...p}>
      {children}
      <Inline>
        <Modal.Close asChild>
          <Button variant="secondary">Cancel</Button>
        </Modal.Close>
        <Modal.Close asChild>
          <Button variant="danger" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </Modal.Close>
      </Inline>
    </Dialog>
  )
}
export function Popover({
  trigger,
  open,
  onOpenChange,
  ...p
}: Props<typeof Flyout.Content> & {
  trigger: ReactElement
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  return (
    <Flyout.Root open={open} onOpenChange={onOpenChange}>
      <Flyout.Trigger asChild>{trigger}</Flyout.Trigger>
      <Flyout.Portal>
        <Flyout.Content
          sideOffset={6}
          collisionPadding={12}
          {...p}
          className={cx('tl-floating', p.className)}
        />
      </Flyout.Portal>
    </Flyout.Root>
  )
}
export function Tooltip({ trigger, ...p }: Props<typeof Tip.Content> & { trigger: ReactElement }) {
  return (
    <Tip.Provider>
      <Tip.Root>
        <Tip.Trigger asChild>{trigger}</Tip.Trigger>
        <Tip.Portal>
          <Tip.Content {...p} className={cx('tl-floating', p.className)} />
        </Tip.Portal>
      </Tip.Root>
    </Tip.Provider>
  )
}
