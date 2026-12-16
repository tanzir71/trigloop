import { writeFileSync, mkdirSync } from 'node:fs'
import { manifestJsonSchema } from './json-schema'
mkdirSync('dist', { recursive: true })
writeFileSync('dist/manifest.schema.json', JSON.stringify(manifestJsonSchema(), null, 2))
