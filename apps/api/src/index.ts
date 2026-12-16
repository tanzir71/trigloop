import { createServer } from './server'
const { app, store } = await createServer()
await app.listen({
  host: store.config.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1',
  port: store.config.PORT,
})
console.log('Trigloop API listening on port', store.config.PORT)
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => void app.close())
