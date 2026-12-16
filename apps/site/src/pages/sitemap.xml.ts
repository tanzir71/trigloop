import { absolute } from '../site.mjs'
import { integrations, root } from '../catalog'
import { pages } from '../pages-data'
import { readdirSync } from 'node:fs'
export function GET() {
  const paths = [
    '',
    'agents',
    'integrations',
    ...Object.keys(pages),
    ...integrations.map((m) => 'integrations/' + m.id),
    ...readdirSync(root + '/apps/site/src/content/compare').map(
      (n) => 'compare/' + n.replace('.json', ''),
    ),
  ]
  return new Response(
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      paths
        .map((path) => '<url><loc>' + absolute(path ? path + '/' : '') + '</loc></url>')
        .join('') +
      '</urlset>',
  )
}
