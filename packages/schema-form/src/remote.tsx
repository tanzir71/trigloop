import { useEffect, useRef, useState } from 'react'
import type { FieldSpec, Option, Values } from '@trigloop/schema'
import {
  Alert,
  Button,
  MultiSelect,
  SearchInput,
  Select,
  Stack,
  Tabs,
  TextInput,
  Spinner,
} from '@trigloop/ui'
import type { RenderProps } from './types'
import { SchemaForm } from './form'

function dependencies({ spec, values }: RenderProps) {
  return JSON.stringify(spec.dependsOn?.map((k) => values[k]) ?? [])
}
export function Options(p: RenderProps) {
  const { spec: f, ctx, values, value, change, id } = p
  const [options, set] = useState<Option[]>([]),
    [search, query] = useState(''),
    [cursor, page] = useState(''),
    [next, more] = useState('')
  const [loading, wait] = useState(false),
    [error, fail] = useState(false)
  const dep = dependencies(p)
  const current = useRef({ ctx, values })
  current.current = { ctx, values }
  const dynamic = f.dynamicOptions ?? f.resource?.list
  const enabled = Boolean(dynamic && ctx.loadOptions)
  useEffect(() => {
    page('')
    more('')
    set([])
  }, [dep, search])
  useEffect(() => {
    const { ctx, values } = current.current
    if (!enabled || !ctx.loadOptions) return
    let alive = true
    const load = ctx.loadOptions
    wait(true)
    fail(false)
    const timer = setTimeout(
      () => {
        load(f.key, values, search, cursor)
          .then((data) => {
            if (!alive) return
            const items = Array.isArray(data) ? data : data.items
            set((old) => (cursor ? [...old, ...items] : items))
            more(Array.isArray(data) ? '' : (data.nextCursor ?? ''))
          })
          .catch(() => {
            if (alive) fail(true)
          })
          .finally(() => {
            if (alive) wait(false)
          })
      },
      search ? 250 : 0,
    )
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [enabled, f.key, dep, search, cursor])
  const list = f.options ?? options
  const selected = String(value ?? '')
  return (
    <Stack gap={6}>
      {dynamic?.searchable && (
        <SearchInput
          aria-label={'Search ' + f.label}
          value={search}
          onChange={(e) => query(e.target.value)}
        />
      )}
      {f.type === 'multiselect' ? (
        <MultiSelect
          id={id}
          aria-describedby={id + '-help'}
          options={list}
          value={Array.isArray(value) ? value : []}
          onChange={(e) => change(Array.from(e.target.selectedOptions, (opt) => opt.value))}
        />
      ) : (
        <Select
          id={id}
          aria-describedby={id + '-help'}
          value={selected}
          placeholder={f.placeholder ?? 'Select…'}
          options={
            selected && !list.some((o) => o.value === selected)
              ? [{ value: selected, label: selected }, ...list]
              : list
          }
          onChange={(e) => change(e.target.value || undefined)}
        />
      )}
      {loading && <Spinner />}
      {error && <Alert tone="danger">Could not load options</Alert>}
      {next && (
        <Button variant="secondary" disabled={loading} onClick={() => page(next)}>
          Load more
        </Button>
      )}
    </Stack>
  )
}
export function Resource(p: RenderProps) {
  const spec = p.spec.resource!
  const selected = p.value as { mode: string; value: string; id: string } | undefined
  const mode = selected?.mode ?? spec.modes[0]
  function update(v: unknown) {
    const value = String(v ?? '')
    const id = mode === 'url' ? (new RegExp(spec.urlPattern!).exec(value)?.groups?.id ?? '') : value
    p.change({ mode, value, id })
  }
  return (
    <Tabs
      value={mode}
      onValueChange={(mode) => p.change({ mode, value: '', id: '' })}
      items={spec.modes.map((m) => ({
        value: m,
        label: m === 'list' ? 'List' : m.toUpperCase(),
        content:
          m === 'list' ? (
            <Options {...p} value={selected?.value} change={update} />
          ) : (
            <TextInput
              id={p.id}
              value={selected?.value ?? ''}
              onChange={(e) => update(e.target.value)}
              placeholder={m === 'url' ? 'Paste a URL' : 'Enter an ID'}
            />
          ),
      }))}
    />
  )
}
export function Dynamic(p: RenderProps) {
  const [fields, set] = useState<FieldSpec[]>(),
    [failed, fail] = useState(false)
  const dep = dependencies(p),
    latest = useRef(p)
  latest.current = p
  useEffect(() => {
    const { ctx, values, spec } = latest.current
    if (!ctx.loadFields) return
    let alive = true
    fail(false)
    set(undefined)
    ctx
      .loadFields(spec.key, values)
      .then((items) => {
        if (alive) set(items)
      })
      .catch(() => {
        if (alive) fail(true)
      })
    return () => {
      alive = false
    }
  }, [dep, p.spec.key, !!p.ctx.loadFields])
  return failed ? (
    <Alert tone="danger">Could not load fields</Alert>
  ) : fields ? (
    <SchemaForm
      fields={fields}
      context={p.ctx}
      value={(p.value ?? {}) as Values}
      onChange={p.change}
    />
  ) : p.ctx.loadFields ? (
    <Spinner />
  ) : (
    <Alert>Configure dependencies to load fields.</Alert>
  )
}
async function upload(file: File) {
  const body = new FormData()
  body.append('file', file)
  const result = await fetch('/api/files', { method: 'POST', body })
  if (!result.ok) throw Error()
  return (await result.json()) as { fileId: string }
}
export function FileControl({ id, spec, value, ctx, change }: RenderProps) {
  const [err, fail] = useState(''),
    [busy, wait] = useState(false)
  return (
    <Stack>
      <TextInput
        id={id}
        aria-describedby={id + '-help'}
        type="file"
        disabled={busy}
        accept={spec.accept?.join(',')}
        onChange={async (e) => {
          const file = e.target.files?.[0]
          if (!file) return
          if (file.size > (spec.maxBytes ?? 10485760)) {
            fail('File exceeds the size limit')
            return
          }
          wait(true)
          fail('')
          try {
            change({
              ...(await (ctx.upload ?? upload)(file)),
              name: file.name,
              size: file.size,
              mimeType: file.type,
            })
          } catch {
            fail('Upload failed')
          } finally {
            wait(false)
          }
        }}
      />
      {value != null && <small>{(value as { name?: string }).name}</small>}
      {err && <Alert tone="danger">{err}</Alert>}
    </Stack>
  )
}
