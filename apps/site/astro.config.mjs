import { URL } from 'node:url'
import { defineConfig } from 'astro/config'
import react from '@astrojs/react'
import tailwind from '@tailwindcss/vite'
import { SITE_URL } from './src/site.mjs'
const base = new URL(SITE_URL)
export default defineConfig({
  site: base.origin,
  base: base.pathname.replace(/\/$/, ''),
  output: 'static',
  trailingSlash: 'always',
  integrations: [react()],
  vite: { plugins: [tailwind()], ssr: { noExternal: [/^@trigloop\//] } },
})
