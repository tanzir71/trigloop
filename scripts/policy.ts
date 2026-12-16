import ts from 'typescript'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { IntegrationRegistry } from '@trigloop/schema/registry'

export function checkSource(file: string, source: string, ids: Set<string>) {
  const path = file.replaceAll('\\', '/')
  const errors: string[] = []
  const app = path.startsWith('apps/web/src/')
  const site = path.startsWith('apps/site/src/')
  const skip = /\.test\.tsx?$/.test(path) || path === 'apps/web/src/gallery/load-manifests.ts'
  const report = (offset: number, rule: string, detail: string) =>
    errors.push(
      path + ':' + source.slice(0, offset).split('\n').length + ': ' + rule + ': ' + detail,
    )
  if (path.startsWith('apps/web/src/routes/') && source.trimEnd().split('\n').length > 250)
    report(0, 'route-size', 'More than 250 lines')
  if (site && path.endsWith('.astro')) {
    for (const m of source.matchAll(
      /<(?:button|input|select|textarea|dialog)\b|@radix-ui\/|['"]radix-ui['"]/g,
    ))
      report(m.index, 'primitives-only', m[0])
    return errors
  }
  const doc = ts.createSourceFile(
    path,
    source,
    ts.ScriptTarget.Latest,
    true,
    path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  )
  function inspect(n: ts.Node) {
    if (ts.isStringLiteralLike(n)) {
      if (!site && !skip && ids.has(n.text)) report(n.getStart(doc), 'no-bespoke', n.text)
      if ((site || app) && /^(?:@radix-ui\/|radix-ui(?:\/|$))/.test(n.text))
        report(n.getStart(doc), 'primitives-only', n.text)
    }
    if (
      (app || site) &&
      (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) &&
      /^(button|input|select|textarea|dialog)$/.test(n.tagName.getText(doc))
    )
      report(n.getStart(doc), 'primitives-only', n.tagName.getText(doc))
    ts.forEachChild(n, inspect)
  }
  inspect(doc)
  return errors
}
export function checkRepo() {
  const manifests = IntegrationRegistry.loadFromDir('integrations', false).list()
  const ids = new Set(
    manifests.flatMap((m) => [
      m.id,
      ...[...m.triggers, ...m.actions].map((op) => m.id + '.' + op.key),
    ]),
  )
  const errors: string[] = []
  function walk(dir: string) {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) walk(path)
      else if (/\.(?:[cm]?[tj]sx?|astro)$/.test(path))
        errors.push(...checkSource(path, readFileSync(path, 'utf8'), ids))
    }
  }
  for (const dir of ['apps/web', 'apps/site', 'packages/ui', 'packages/schema-form'])
    walk(dir + '/src')
  return errors
}
