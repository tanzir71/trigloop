import { useState } from 'react'
import type { Values } from '@trigloop/schema'
import { buildTokenCatalog } from '@trigloop/schema-form'
import { useManifests, type Workflow, type Step } from '../api'
import { useDraft } from './useDraft'
import { useTask } from '../shared'
const empty = (id: string): Step => ({ id, integrationId: '', operationKey: '', inputs: {} })

export function useBuilder(initial: Workflow) {
  const draft = useDraft(initial),
    { row, change, flush } = draft,
    task = useTask()
  const { definition: def } = row,
    { trigger, steps } = def
  const [selected, select] = useState(''),
    [editing, rename] = useState(false)
  const [outputs, record] = useState<Values>({})
  const all = [trigger ?? empty('trigger'), ...steps]
  const registry = useManifests(all.map((s) => s.integrationId))
  const index = all.findIndex((s) => s.id === selected)
  const step = all[index] ?? empty(selected)
  const tokens =
    trigger && selected !== 'trigger'
      ? buildTokenCatalog(
          { version: 1, trigger, steps: index < 0 ? steps : steps.slice(0, index - 1) },
          outputs,
          registry,
        )
      : []
  function update(next: Step) {
    const existing = all.findIndex((s) => s.id === next.id)
    const before = existing < 0 ? all : all.slice(0, existing)
    record((prev) => Object.fromEntries(before.map((s) => [s.id, prev[s.id]])))
    if (next.id === 'trigger')
      change({ definition: { ...def, trigger: { ...next, id: 'trigger' } } })
    else
      change({
        definition: {
          ...def,
          steps: existing < 0 ? [...steps, next] : steps.map((s) => (s.id === next.id ? next : s)),
        },
      })
  }
  function move(i: number, by: number) {
    const reordered = [...steps]
    reordered.splice(i + by, 0, ...reordered.splice(i, 1))
    record({})
    change({ definition: { ...def, steps: reordered } })
  }
  function add() {
    let n = steps.length + 1
    while (steps.some((s) => s.id === 's' + n)) n++
    select('s' + n)
  }

  return {
    draft,
    row,
    change,
    flush,
    task,
    def,
    trigger,
    steps,
    selected,
    select,
    editing,
    rename,
    outputs,
    record,
    all,
    registry,
    step,
    tokens,
    update,
    move,
    add,
  }
}
