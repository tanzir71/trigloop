import { absolute } from '../site.mjs'
export function GET() {
  return new Response('User-agent: *\nAllow: /\nSitemap: ' + absolute('sitemap.xml') + '\n')
}
