export type TemplateScope = Record<string, unknown>
const reserved = new Set(['__proto__', 'constructor', 'prototype'])
export function safeKey(key: string) {
  if (reserved.has(key)) throw Error('Forbidden path segment: ' + key)
  return key
}
export function pathSegments(path: string) {
  const segments: string[] = []
  const part = /(?:^|\.)([a-zA-Z_$][\w$-]*)|\[(\d+|"(?:[^"\\]|\\.)*")\]/y
  let pos = 0
  while (pos < path.length) {
    part.lastIndex = pos
    const match = part.exec(path)
    if (!match) throw Error('Invalid path: ' + path)
    segments.push(safeKey(match[1] ?? String(JSON.parse(match[2]))))
    pos = part.lastIndex
  }
  if (!segments.length) throw Error('Expected a data path')
  return segments
}
export function getPath(root: unknown, path?: string) {
  if (!path) return root
  let v = root
  for (const key of pathSegments(path)) {
    if (v == null || !Object.hasOwn(Object(v), key)) return undefined
    v = (v as TemplateScope)[key]
    if (typeof v === 'function') throw Error('Functions are not data')
  }
  return v
}

export function formatDate(value: unknown, format = 'YYYY-MM-DD') {
  const d = new Date(typeof value === 'number' ? value : String(value))
  if (Number.isNaN(+d)) throw Error('Invalid date')
  const iso = d.toISOString()
  const parts: Record<string, string> = {
    YYYY: iso.slice(0, 4),
    MM: iso.slice(5, 7),
    DD: iso.slice(8, 10),
    HH: iso.slice(11, 13),
    mm: iso.slice(14, 16),
    ss: iso.slice(17, 19),
  }
  return format.replace(/YYYY|MM|DD|HH|mm|ss/g, (k) => parts[k])
}
type Helper = (v: unknown, arg?: string) => unknown
const helpers: Record<string, Helper> = {
  upper: (v) => String(v ?? '').toUpperCase(),
  lower: (v) => String(v ?? '').toLowerCase(),
  trim: (v) => String(v ?? '').trim(),
  json: (v) => JSON.stringify(v),
  default: (v, arg) => (v == null || v === '' ? arg : v),
  urlencode: (v) => encodeURIComponent(String(v ?? '')),
  date: formatDate,
  number: (v) => Number(v),
}
function parseToken(source: string) {
  const parts = source.match(/(?:[^"|]|"(?:[^"\\]|\\.)*")+|\|/g)
  if (!parts || parts.join('') !== source) throw Error('Malformed token')
  const path = parts.shift()!.trim()
  const segments = pathSegments(path)
  const pipe: { name: string; arg?: string }[] = []
  while (parts.length) {
    if (parts.shift() !== '|') throw Error('Expected pipe')
    const m = /^([a-z]+)(?::("(?:[^"\\]|\\.)*"))?$/.exec(parts.shift()?.trim() ?? '')
    if (!m || !Object.hasOwn(helpers, m[1])) throw Error('Unknown helper')
    if (Boolean(m[2]) !== ['date', 'default'].includes(m[1])) throw Error('Invalid helper argument')
    pipe.push({ name: m[1], arg: m[2] ? JSON.parse(m[2]) : undefined })
  }
  return { path, segments, pipe }
}
type Token = ReturnType<typeof parseToken>
export function parseTemplate(text: string) {
  const parts: (string | Token)[] = []
  let start = 0
  for (const m of text.matchAll(/{{((?:[^{}"]|"(?:[^"\\]|\\.)*")*)}}/g)) {
    const plain = text.slice(start, m.index)
    if (plain.includes('{{')) throw Error('Unclosed token')
    if (plain) parts.push(plain)
    parts.push(parseToken(m[1]))
    start = m.index + m[0].length
  }
  const rest = text.slice(start)
  if (rest.includes('{{')) throw Error('Unclosed token')
  if (rest) parts.push(rest)
  return parts
}
export const wholeToken = (s: string) => {
  const p = parseTemplate(s)
  return p.length === 1 && typeof p[0] !== 'string'
}
export function resolveTemplates(
  value: unknown,
  scope: TemplateScope,
  warnings: string[] = [],
  omitEmpty = false,
): unknown {
  if (typeof value === 'string') {
    const parts = parseTemplate(value).map((p) => {
      if (typeof p === 'string') return p
      let v = getPath(scope, p.path)
      if (v === undefined) warnings.push('Unresolved token: ' + p.path)
      for (const { name, arg } of p.pipe) v = helpers[name](v, arg)
      return v
    })
    return parts.length === 1
      ? parts[0]
      : parts
          .map((p) => (p == null ? '' : typeof p === 'object' ? JSON.stringify(p) : String(p)))
          .join('')
  }
  if (Array.isArray(value)) return value.map((v) => resolveTemplates(v, scope, warnings, omitEmpty))
  if (value && typeof value === 'object') {
    const entries = []
    for (const [key, v] of Object.entries(value)) {
      safeKey(key)
      const resolved = resolveTemplates(v, scope, warnings, omitEmpty)
      if (
        omitEmpty &&
        typeof v === 'string' &&
        wholeToken(v) &&
        (resolved === '' || resolved === undefined)
      )
        continue
      entries.push([key, resolved])
    }
    return Object.fromEntries(entries)
  }
  return value
}
export function childPath(parent: string, key: string, index = false) {
  safeKey(key)
  if (index) return parent + '[' + key + ']'
  return /^[a-zA-Z_$][\w$]*$/.test(key)
    ? (parent ? parent + '.' : '') + key
    : parent + '[' + JSON.stringify(key) + ']'
}
export function listTokenPaths(sample: unknown, root = ''): string[] {
  if (!sample || typeof sample !== 'object') return []
  return Object.entries(sample).flatMap(([key, value]) => {
    if (reserved.has(key)) return []
    const path = childPath(root, key, Array.isArray(sample))
    return [path, ...listTokenPaths(value, path)]
  })
}
