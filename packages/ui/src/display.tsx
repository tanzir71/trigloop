import {
  useState,
  type ComponentPropsWithRef as Props,
  type ReactNode,
  type CSSProperties,
} from 'react'
import { Clock, Globe, Filter, Webhook, Hourglass, Wand2, Contact, Braces } from 'lucide-react'
import { cx, type Box } from './layout'
import { Button } from './actions'
export function Badge({
  tone = 'neutral',
  dot,
  children,
  ...p
}: Props<'span'> & { tone?: 'accent' | 'neutral' | 'onDark'; dot?: boolean }) {
  return (
    <span {...p} className={cx('tl-badge', tone, p.className)}>
      {dot && '● '}
      {children}
    </span>
  )
}
export function Timestamp({ value, ...p }: Props<'time'> & { value: number }) {
  const date = new Date(value),
    seconds = (value - Date.now()) / 1000
  const unit =
    Math.abs(seconds) < 60
      ? 'second'
      : Math.abs(seconds) < 3600
        ? 'minute'
        : Math.abs(seconds) < 86400
          ? 'hour'
          : 'day'
  return (
    <time title={date.toLocaleString()} dateTime={date.toISOString()} {...p}>
      {new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(
        Math.round(seconds / { second: 1, minute: 60, hour: 3600, day: 86400 }[unit]),
        unit,
      )}
    </time>
  )
}
export function Duration({ ms, ...p }: Props<'span'> & { ms: number }) {
  return <span {...p}>{ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(1) + ' s'}</span>
}
export function CodeBlock(p: Props<'pre'>) {
  return <pre {...p} className={cx('tl-code', p.className)} />
}
export function KeyValueList({ data, ...p }: Props<'dl'> & { data: Record<string, ReactNode> }) {
  return (
    <dl {...p}>
      {Object.entries(data).map(([k, v]) => (
        <div className="tl-pair" key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}
const icons: Record<string, typeof Clock> = {
  clock: Clock,
  globe: Globe,
  filter: Filter,
  webhook: Webhook,
  hourglass: Hourglass,
  'wand-2': Wand2,
  contact: Contact,
  braces: Braces,
}
export function IntegrationIcon({
  name,
  icon,
  brandColor,
  ...p
}: Props<'span'> & { name: string; icon?: string; brandColor?: string }) {
  const Icon = icon?.startsWith('lucide:') ? icons[icon.slice(7)] : undefined
  return (
    <span
      aria-hidden
      {...p}
      className={cx('tl-icon', p.className)}
      style={{ '--integration-accent': brandColor, ...p.style } as CSSProperties}
    >
      {Icon ? (
        <Icon size={20} />
      ) : icon && !icon.startsWith('lucide:') ? (
        <img src={icon} alt="" width="22" height="22" />
      ) : (
        name.slice(0, 2).toUpperCase()
      )}
    </span>
  )
}
export type Column<T> = {
  label: string
  render: (row: T) => ReactNode
  sort?: (row: T) => string | number
}
export function Table<T>({
  rows,
  columns,
  empty = 'Nothing here yet',
  rowKey,
  ...p
}: Box & { rows: T[]; columns: Column<T>[]; empty?: ReactNode; rowKey: (row: T) => string }) {
  const [sort, set] = useState({ index: -1, direction: 1 })
  const compare = columns[sort.index]?.sort
  const data = compare
    ? rows.toSorted(
        (a, b) =>
          sort.direction *
          String(compare(a)).localeCompare(String(compare(b)), undefined, { numeric: true }),
      )
    : rows
  return (
    <div {...p} className={cx('tl-table', p.className)}>
      <table>
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th
                key={i}
                scope="col"
                aria-sort={
                  sort.index === i ? (sort.direction > 0 ? 'ascending' : 'descending') : undefined
                }
              >
                {c.sort ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      set({ index: i, direction: sort.index === i ? -sort.direction : 1 })
                    }
                  >
                    {c.label} {sort.index === i ? (sort.direction > 0 ? '↑' : '↓') : '↕'}
                  </Button>
                ) : (
                  c.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((c, i) => (
                <td key={i}>{c.render(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && empty}
    </div>
  )
}
export function JsonTree({
  value,
  onSelectPath,
  query = '',
  ...p
}: Box & { value: unknown; onSelectPath?: (path: string) => void; query?: string }) {
  function tree(v: unknown, path: string, label: string): ReactNode {
    const nested = typeof v === 'object' && v !== null
    const name = label + (nested ? '' : ': ' + String(JSON.stringify(v)))
    if (
      query &&
      !path.toLowerCase().includes(query.toLowerCase()) &&
      !String(JSON.stringify(v)).toLowerCase().includes(query.toLowerCase())
    )
      return null
    const caption =
      onSelectPath && path ? (
        <Button
          size="sm"
          variant="ghost"
          onClick={(e) => {
            e.preventDefault()
            onSelectPath(path)
          }}
        >
          {name}
        </Button>
      ) : (
        name
      )
    if (!nested) return <div key={path}>{caption}</div>
    return (
      <details open key={path}>
        <summary>
          {caption} ({Object.keys(v).length})
        </summary>
        {Object.entries(v).map(([k, x]) =>
          tree(
            x,
            path +
              (Array.isArray(v)
                ? '[' + k + ']'
                : /^[a-zA-Z_$][\w$]*$/.test(k)
                  ? (path ? '.' : '') + k
                  : '[' + JSON.stringify(k) + ']'),
            k,
          ),
        )}
      </details>
    )
  }
  return (
    <div {...p} className={cx('tl-json', p.className)}>
      {tree(value, '', 'Data')}
    </div>
  )
}
