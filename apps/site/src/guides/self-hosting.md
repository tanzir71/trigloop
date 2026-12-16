Docker Compose builds Trigloop from the repository and starts a local demo with SQLite, a worker and a mock service in one container.

## Start the demo

```sh
git clone https://github.com/tanzir71/trigloop.git
cd trigloop
docker compose up --build -d
docker compose exec trigloop cat /data/seed-password
```

The last command displays your initial password in the terminal. Sign in at [localhost:4000](http://localhost:4000) as `dev@trigloop.local`. Skip the password command if you supplied `TRIGLOOP_SEED_PASSWORD` before the first start.

Run `docker compose ps` to check container health and `docker compose down` to stop it. The named volumes retain your data and integration manifests.

## Prepare a public host

The supplied Compose configuration binds to loopback. Keep it private. For a production deployment, disable `TRIGLOOP_BOOTSTRAP` and `TRIGLOOP_MOCK`, and configure the [environment settings](https://github.com/tanzir71/trigloop/blob/main/.env.example).

| Variable | Value |
| --- | --- |
| `TRIGLOOP_ENCRYPTION_KEY` | 32 random bytes encoded in base64 |
| `SESSION_SECRET` | A separate random secret of at least 32 characters |
| `PUBLIC_BASE_URL` | Your external HTTPS origin |
| `DATA_DIR`, `DATABASE_URL`, `INTEGRATIONS_DIR` | Persistent storage for files, SQLite and manifests |

Put a TLS reverse proxy in front of port 4000. Forward the original host and protocol. Register the public URL with `/oauth/callback` appended for each OAuth provider. Restrict outbound network access to trusted destinations.

## Back up and upgrade

Keep a consistent SQLite backup together with uploaded files and installed manifests. Store the matching encryption key separately. The local demo keeps generated keys in its data volume. Test a restore in isolation before replacing the running image.
