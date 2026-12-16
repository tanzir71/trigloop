import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { IntegrationManifestSchema, type IntegrationManifest } from './manifest'
import { issues } from './validate'

export class IntegrationRegistry {
  private directory = ''
  private stamp = 0
  changed() {
    return !!this.directory && statSync(this.directory).mtimeMs !== this.stamp
  }
  private manifests = new Map<string, IntegrationManifest>()
  static loadFromDir(dir: string, production = process.env.NODE_ENV === 'production') {
    return new IntegrationRegistry().loadFromDir(dir, production)
  }
  loadFromDir(dir: string, production = process.env.NODE_ENV === 'production') {
    const next = new Map<string, IntegrationManifest>()
    const errors: string[] = []
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue
      const id = entry.name
      try {
        const parsed = IntegrationManifestSchema.safeParse(
          JSON.parse(readFileSync(join(dir, id, 'manifest.json'), 'utf8')),
        )
        if (!parsed.success) {
          errors.push(...issues(parsed.error).map((i) => id + ': ' + i.pointer + ': ' + i.message))
          continue
        }
        if (next.has(parsed.data.id)) {
          errors.push(id + ': /id: Duplicate integration id')
          continue
        }
        if (parsed.data.id !== id) {
          errors.push(id + ': /id: Directory name must match id')
          continue
        }
        next.set(id, parsed.data)
      } catch {
        errors.push(id + ': /: Cannot read valid manifest JSON')
      }
    }
    if (errors.length) {
      if (!production) throw new Error(errors.join('\n'))
      console.error(errors.join('\n'))
    }
    this.directory = dir
    this.stamp = statSync(dir).mtimeMs
    this.manifests = next
    return this
  }
  list() {
    return [...this.manifests.values()]
  }
  get(id: string) {
    return this.manifests.get(id)
  }
  getOperation(id: string, key: string) {
    const m = this.get(id)
    return m && [...m.triggers, ...m.actions].find((op) => op.key === key)
  }
}
