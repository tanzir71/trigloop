import { it, expect } from 'vitest'
import { TriggerSpecSchema } from '@trigloop/schema'
import { pollBatch } from './poll'
const spec = TriggerSpecSchema.parse({
  kind: 'polling',
  key: 'poll',
  name: 'List',
  description: '',
  inputs: [],
  operation: { method: 'GET', url: '/items' },
  intervalSeconds: 60,
  dedupeKey: 'id',
  itemsPath: 'items',
})
if (spec.kind !== 'polling') throw Error()
const items = [{ id: 10 }, { id: 9 }, { id: 9 }, { id: 8 }]
it('applies first-run policies and deduplicates across polls', () => {
  const latest = pollBatch({ ...spec, firstRun: 'emitLatest' }, { items }, {}, true)
  expect(latest.events.map((e) => e.key)).toEqual(['10'])
  expect(pollBatch(spec, { items }, latest.cursor, false).events).toEqual([])
  expect(
    pollBatch({ ...spec, firstRun: 'emitAll' }, { items }, {}, true).events.map((e) => e.key),
  ).toEqual(['8', '9', '10'])
})
it('tracks numeric last IDs and keeps the seen set bounded', () => {
  const cursor = pollBatch({ ...spec, dedupe: { strategy: 'lastId' } }, items, {}, true).cursor
  expect(cursor.value).toBe(10)
  const batch = pollBatch(
    { ...spec, dedupe: { strategy: 'lastId' } },
    [{ id: 11 }, { id: 7 }],
    cursor,
    false,
  )
  expect(batch.events.map((e) => e.key)).toEqual(['11'])
  expect(
    pollBatch(
      spec,
      Array.from({ length: 1010 }, (_, id) => ({ id })),
      {},
      true,
    ).cursor.seen,
  ).toHaveLength(1000)
})
