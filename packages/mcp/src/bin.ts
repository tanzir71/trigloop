#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { serveStdio } from './index'
const { values } = parseArgs({ options: { url: { type: 'string' }, token: { type: 'string' } } })
const token = values.token ?? process.env.TRIGLOOP_TOKEN
if (!token) throw Error('Set TRIGLOOP_TOKEN or use --token')
await serveStdio(values.url ?? process.env.TRIGLOOP_URL ?? 'http://localhost:4000', token)
