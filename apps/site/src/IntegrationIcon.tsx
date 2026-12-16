import { Clock, Braces, Contact, Filter, Globe, Hourglass, Wand2, Webhook, Zap } from 'lucide-react'
import type { IntegrationManifest } from '@trigloop/schema'
const icons: Record<string, typeof Zap> = {
  clock: Clock,
  github: Braces,
  contact: Contact,
  filter: Filter,
  globe: Globe,
  hourglass: Hourglass,
  'wand-2': Wand2,
  webhook: Webhook,
}
export function IntegrationIcon({ manifest }: { manifest: IntegrationManifest }) {
  const name = manifest.icon?.replace(/^lucide:/, '') ?? ''
  const Icon = Object.hasOwn(icons, name) ? icons[name] : Zap
  return (
    <span className="tile" data-icon={name} style={{ backgroundColor: manifest.brandColor }}>
      <Icon size={21} aria-hidden="true" />
    </span>
  )
}
