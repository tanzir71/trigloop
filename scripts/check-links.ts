import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { SITE_URL } from '../apps/site/src/site.mjs'
const dir = 'apps/site/dist'
const sitemap = readFileSync(join(dir, 'sitemap.xml'), 'utf8')
const html = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((file) =>
  file.endsWith('index.html'),
)
const errors: string[] = []
for (const file of html) {
  const page = new URL(file.replaceAll('\\', '/').replace(/index\.html$/, ''), SITE_URL)
  const source = readFileSync(join(dir, file), 'utf8')
  if (!sitemap.includes('<loc>' + page.href + '</loc>')) errors.push(file + ' missing from sitemap')
  if ([...source.matchAll(/<h1\b/g)].length !== 1) errors.push(file + ' needs one h1')
  if (/file:\/\/|\/Users\/tanzir|figma.com\/api\/mcp/i.test(source))
    errors.push(file + ' includes local or temporary URL')
  for (const [, path] of source.matchAll(/(?:href|src)="(.*?)"/g)) {
    const link = new URL(path, page)
    if (link.origin !== page.origin) continue
    const target = join(
      dir,
      decodeURIComponent(link.pathname.slice(new URL(SITE_URL).pathname.length)),
      link.pathname.endsWith('/') ? 'index.html' : '',
    )
    if (!link.href.startsWith(SITE_URL) || !existsSync(target))
      errors.push(file + ' broken link ' + path)
    else if (link.hash && !readFileSync(target, 'utf8').includes('id="' + link.hash.slice(1) + '"'))
      errors.push(file + ' missing anchor ' + path)
  }
}
if (!html.length || errors.length) throw Error('Invalid site: ' + errors.join('\n'))
console.log(html.length + ' pages checked, all internal links and sitemap entries valid.')
