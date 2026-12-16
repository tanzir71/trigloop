import { GET as summary } from './llms.txt'
import { pages } from '../pages-data'
import { spec } from '../catalog'
export async function GET() {
  return new Response(
    (await summary().text()) +
      '\n' +
      Object.entries(pages)
        .filter(([key]) => key.startsWith('docs') && key !== 'docs/manifest-spec')
        .map(([, [title, copy]]) => '\n# ' + title + '\n\n' + copy + '\n')
        .join('') +
      '\n' +
      spec,
    { headers: { 'content-type': 'text/plain; charset=utf-8' } },
  )
}
