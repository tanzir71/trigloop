import { formatDate } from '@trigloop/templating'
import { HttpOperationSchema, type Values } from '@trigloop/schema'
import { HttpFailure } from './http'
function pairs(v: unknown) {
  return Object.fromEntries(
    ((v ?? []) as { key: string; value: unknown }[]).map(({ key, value }) => [key, String(value)]),
  )
}
export function genericRequest(v: Values) {
  const body =
    v.bodyType === 'json' && v.jsonBody !== undefined
      ? { type: 'json', value: v.jsonBody }
      : v.bodyType === 'form'
        ? { type: 'form', value: pairs(v.formBody) }
        : v.bodyType === 'raw'
          ? { type: 'raw', value: v.rawBody ?? '', contentType: v.contentType }
          : undefined
  return HttpOperationSchema.parse({
    method: v.method,
    url: v.url,
    query: pairs(v.query),
    headers: pairs(v.headers),
    timeoutMs: v.timeoutMs,
    body,
  })
}
export function transform(v: Values) {
  const text = String(v.value)
  switch (v.transform) {
    case 'text.upper':
      return text.toUpperCase()
    case 'text.lower':
      return text.toLowerCase()
    case 'text.trim':
      return text.trim()
    case 'text.replace':
      return text.replaceAll(String(v.find), () => String(v.replaceWith ?? ''))
    case 'text.split':
      return text.split(String(v.separator ?? ','))
    case 'number.format': {
      const num = Number(text)
      if (!Number.isFinite(num)) throw new HttpFailure('Invalid number', 400)
      const decimals = v.format ? (String(v.format).split('.')[1]?.length ?? 0) : undefined
      return new Intl.NumberFormat('en-US', {
        useGrouping: v.format ? String(v.format).includes(',') : true,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(num)
    }
    case 'date.format':
      return formatDate(v.value, v.format ? String(v.format) : undefined)
    case 'json.parse':
      return JSON.parse(text)
    case 'json.stringify':
      return JSON.stringify(v.value)
    default:
      throw new HttpFailure('Unknown transform', 400)
  }
}
export function delay(v: Values) {
  const units: Record<string, number> = {
    seconds: 1000,
    minutes: 60000,
    hours: 3600000,
    days: 86400000,
  }
  const duration = Number(v.amount) * units[String(v.unit)]
  if (!Number.isFinite(duration) || duration <= 0 || duration > 604800000)
    throw new HttpFailure('Delay must be between one second and seven days', 400)
  return Date.now() + duration
}
