Run Trigloop on your computer and send a sample event through the webhook demo. The demo uses a local echo service.

## Start the local services

Install Node.js 22 or newer and pnpm 10. Open a terminal and run the following commands.

```sh
git clone https://github.com/tanzir71/trigloop.git
cd trigloop
pnpm install --frozen-lockfile
pnpm seed
pnpm dev
```

Open [localhost:5173](http://localhost:5173) and sign in as `dev@trigloop.local` with the password from `.data/seed-password`. You can also create an empty workspace with a different email.

## Run the demo

Open **Webhook demo** and enable it. Copy its webhook URL, then replace the placeholder in this command in another terminal.

```sh
curl -X POST '<webhook-url>' -H 'Content-Type: application/json' \
  -d '{"name":"Ada Lovelace","email":"ada@example.com"}'
```

Treat the webhook URL as a secret. Anyone who knows it can submit events.

## Inspect the result

Open **Run history**, select the new run and expand **Make a request**. The mock service echoes `ADA LOVELACE`. Try a different email domain to see the filter stop the workflow.

For a container build, see [Self-host with Docker](/docs/self-hosting/). To give an agent access, follow the [agent quickstart](/docs/agent-quickstart/).
