import type { TriggerSpec, Values } from '@trigloop/schema'
import { getPath } from '@trigloop/templating'
import { HttpFailure } from './http'
type Poll = Extract<TriggerSpec, { kind: 'polling' }>
type Item = { key: string; payload: Values }
function greater(a: unknown, b: unknown) {
  if (a == null || a === '') return false
  if (b == null || b === '') return true
  if (typeof a === 'number' && typeof b === 'number') return a > b
  return String(a).localeCompare(String(b), 'en', { numeric: true }) > 0
}

export function pollBatch(op: Poll, output: unknown, prior: Values, prime: boolean) {
  const data = Array.isArray(output) ? output : getPath(output, op.itemsPath)
  if (!Array.isArray(data)) throw new HttpFailure('Polling operation must return a list', 422)
  const items: Values[] = op.order === 'oldestFirst' ? data : [...data].reverse()
  const strategy = op.dedupe?.strategy ?? 'seenKeys'
  const seen = new Set((prior.seen ?? []) as string[])
  const pending: Item[] = []
  let value = prior.value ?? '',
    highest = prior.highest ?? ''
  for (const payload of items) {
    const id = getPath(payload, op.dedupeKey)
    if (id == null || id === '')
      throw new HttpFailure('A polling item has no deduplication key', 422)
    const key = String(id)
    const current = getPath(payload, op.dedupe?.path ?? op.dedupeKey)
    if (strategy !== 'seenKeys' && current == null)
      throw new HttpFailure('A polling item has no cursor value', 422)
    if (!seen.has(key) && (strategy === 'seenKeys' || greater(current, prior.highest)))
      pending.push({ key, payload })
    seen.add(key)
    if (strategy !== 'seenKeys' && greater(current, highest)) highest = current as string | number
    const next = op.cursor
      ? getPath(payload, op.cursor.path)
      : strategy === 'seenKeys'
        ? undefined
        : current
    if (next != null && (op.cursor?.aggregate === 'last' || greater(next, value)))
      value = next as string | number
  }
  return {
    events:
      !prime || op.firstRun === 'emitAll'
        ? pending
        : op.firstRun === 'emitLatest'
          ? pending.slice(-1)
          : [],
    cursor: { seen: [...seen].slice(-1000), value, highest },
  }
}
