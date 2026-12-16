import type { ComponentPropsWithRef as Props, ReactNode } from 'react'
import { cx, Card, type Box } from './layout'
import type { ButtonProps } from './actions'
export function ButtonLink({
  variant = 'primary',
  size = 'md',
  className,
  ...p
}: Props<'a'> & Pick<ButtonProps, 'variant' | 'size'>) {
  return <a className={cx('tl-btn', variant, size, className)} {...p} />
}
export function Logo({ mark, className, ...p }: Props<'span'> & { mark: ReactNode }) {
  return (
    <span {...p} className={cx('tl-logo', className)}>
      {mark}Trigloop
    </span>
  )
}
export function FeatureCard({
  icon,
  title,
  children,
  ...p
}: Omit<Box, 'title'> & { icon: ReactNode; title: ReactNode }) {
  return (
    <Card {...p} className={cx('tl-feature', p.className)}>
      <span>{icon}</span>
      <h3>{title}</h3>
      <p>{children}</p>
    </Card>
  )
}
export function Accordion({
  question,
  children,
  icon,
  ...p
}: Props<'details'> & { question: string; icon: ReactNode }) {
  return (
    <details {...p} className={cx('tl-faq', p.className)}>
      <summary>
        <h3>{question}</h3>
        {icon}
      </summary>
      <p>{children}</p>
    </details>
  )
}
export function StatusPill({
  status,
  icon,
  ...p
}: Props<'span'> & { status: string; icon?: ReactNode }) {
  return (
    <span {...p} className={cx('tl-status', status, p.className)}>
      {icon}
      {status}
    </span>
  )
}
export function StepCard({
  icon,
  heading,
  detail,
  children,
  ...p
}: Box & { icon: ReactNode; heading: string; detail: string }) {
  return (
    <Card {...p} className={cx('tl-step', p.className)}>
      {icon}
      <div>
        <small>{detail}</small>
        <strong>{heading}</strong>
      </div>
      {children}
    </Card>
  )
}
export function PreviewField({
  label,
  required,
  helpText,
  children,
  ...p
}: Box & { label: string; required?: boolean; helpText?: string }) {
  return (
    <div {...p} className={cx('tl-preview', p.className)}>
      <span>
        {label}
        {required && <b> *</b>}
      </span>
      <div>{children}</div>
      {helpText && <small>{helpText}</small>}
    </div>
  )
}
