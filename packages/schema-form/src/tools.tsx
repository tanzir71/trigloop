import { useState, useRef, type ReactNode } from 'react'
import { listTokenPaths } from '@trigloop/templating'
import type { WorkflowDefinition, OperationBase, Values } from '@trigloop/schema'
import { Stack, Button, Inline, JsonTree, SearchInput, Popover, EmptyState } from '@trigloop/ui'
import type { TokenCatalog } from './types'

export function DataInspector({
  value,
  onSelectPath,
}: {
  value: unknown
  onSelectPath?: (path: string) => void
}) {
  const [query, set] = useState('')
  return (
    <Stack gap={8}>
      <SearchInput aria-label="Search data" value={query} onChange={(e) => set(e.target.value)} />
      <JsonTree value={value} query={query} onSelectPath={onSelectPath} />
    </Stack>
  )
}
function example(schema: Values): unknown {
  if (schema.properties)
    return Object.fromEntries(
      Object.entries(schema.properties as Record<string, Values>).map(([k, v]) => [k, example(v)]),
    )
  if (schema.items) return [example(schema.items as Values)]
  return null
}
export function buildTokenCatalog(
  def: WorkflowDefinition,
  outputsByStepId: Values,
  registry: { getOperation: (id: string, key: string) => OperationBase | undefined },
): TokenCatalog {
  return [def.trigger, ...def.steps].map((step) => {
    const op = registry.getOperation(step.integrationId, step.operationKey)
    const root = step.id === 'trigger' ? 'trigger' : 'steps.' + step.id + '.output'
    const data = outputsByStepId[step.id] ?? op?.sample ?? example(op?.outputSchema ?? {})
    return {
      id: step.id,
      label: step.name ?? op?.name ?? step.id,
      paths: [root, ...listTokenPaths(data, root)],
    }
  })
}
export function TokenPicker({
  catalog,
  onPick,
}: {
  catalog: TokenCatalog
  onPick: (v: string) => void
}) {
  const [search, set] = useState(''),
    [open, toggle] = useState(false)
  const filtered = catalog
    .map((group) => ({
      ...group,
      paths: group.paths.filter((p) => p.toLowerCase().includes(search.toLowerCase())),
    }))
    .filter((g) => g.paths.length)
  return (
    <Popover
      open={open}
      onOpenChange={toggle}
      trigger={
        <Button size="sm" variant="secondary">
          Insert token
        </Button>
      }
    >
      <Stack gap={6}>
        <SearchInput
          aria-label="Search tokens"
          value={search}
          onChange={(e) => set(e.target.value)}
        />
        {filtered.map((g) => (
          <Stack key={g.id} gap={2}>
            <strong>{g.label}</strong>
            {g.paths.map((p) => (
              <Button
                key={p}
                size="sm"
                variant="ghost"
                onClick={() => {
                  onPick('{{' + p + '}}')
                  toggle(false)
                  set('')
                }}
              >
                {p}
              </Button>
            ))}
          </Stack>
        ))}
        {!filtered.length && <EmptyState title="No matching data" />}
      </Stack>
    </Popover>
  )
}
export function Mapped({
  catalog,
  value,
  onChange,
  children,
}: {
  catalog?: TokenCatalog
  value: string
  onChange: (v: string) => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  return (
    <Stack gap={6} ref={ref}>
      {children}
      {catalog && (
        <Inline>
          <TokenPicker
            catalog={catalog}
            onPick={(token) => {
              const el = ref.current?.querySelector('input,textarea') as
                HTMLInputElement | HTMLTextAreaElement | null
              const start = el?.selectionStart ?? value.length,
                end = el?.selectionEnd ?? start
              onChange(value.slice(0, start) + token + value.slice(end))
              requestAnimationFrame(() => {
                el?.focus()
                el?.setSelectionRange(start + token.length, start + token.length)
              })
            }}
          />
        </Inline>
      )}
    </Stack>
  )
}
export function HelpText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)]+\))/g).map((v, i) => {
        const link = /^\[(.+)\]\((https?:\/\/.+)\)$/.exec(v)
        if (link)
          return (
            <a key={i} href={link[2]} rel="noreferrer" target="_blank">
              {link[1]}
            </a>
          )
        if (v.startsWith('**') && v.endsWith('**')) return <strong key={i}>{v.slice(2, -2)}</strong>
        if (v.startsWith('`') && v.endsWith('`')) return <code key={i}>{v.slice(1, -1)}</code>
        return v
      })}
    </>
  )
}
