import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { and, eq } from 'drizzle-orm'
import argon2 from 'argon2'
import { Store, loadConfig, root, randomSecret, users, workspaces, workflows } from '@trigloop/db'
import { WorkflowDefinitionSchema } from '@trigloop/schema'

const config = loadConfig(),
  store = new Store(config),
  { db } = store
const email = 'dev@trigloop.local',
  name = 'Webhook demo'
const definition = WorkflowDefinitionSchema.parse(
  JSON.parse(readFileSync(join(root, 'fixtures/demo.json'), 'utf8')),
)
try {
  let user = db.select().from(users).where(eq(users.email, email)).get()
  if (!user || user.passwordHash === 'disabled') {
    let password = process.env.TRIGLOOP_SEED_PASSWORD
    if (!password) {
      const file = join(config.DATA_DIR, 'seed-password')
      mkdirSync(config.DATA_DIR, { recursive: true })
      if (!existsSync(file)) writeFileSync(file, randomSecret(), { mode: 0o600, flag: 'wx' })
      password = readFileSync(file, 'utf8').trim()
      console.log('The generated development password is in', file)
    }
    if (password.length < 8) throw Error('The seed password must contain at least 8 characters')
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id })
    user = db
      .insert(users)
      .values({ email, passwordHash })
      .onConflictDoUpdate({
        target: users.email,
        set: { passwordHash },
        setWhere: eq(users.passwordHash, 'disabled'),
      })
      .returning()
      .get()
  }
  const account = user
  store.atomic(() => {
    db.insert(workspaces)
      .values({ name: 'Development', ownerUserId: account.id })
      .onConflictDoNothing()
      .run()
    const ws = db.select().from(workspaces).where(eq(workspaces.ownerUserId, account.id)).get()!
    if (
      !db
        .select()
        .from(workflows)
        .where(and(eq(workflows.workspaceId, ws.id), eq(workflows.name, name)))
        .get()
    )
      db.insert(workflows)
        .values({ workspaceId: ws.id, name, definition, webhookSecret: randomSecret() })
        .run()
  })
  console.log('Demo workspace ready for', email)
} finally {
  store.close()
}
