# Gym Bro

Gym setup, strength and cardio logging, and a recovery-based exercise queue.

## Run locally

Use Node 22+, pnpm, and PostgreSQL 19 (18 also works). Copy `.env.example` to `.env`, set `DATABASE_URL`, and generate `BETTER_AUTH_SECRET` with `openssl rand -hex 32`.

```sh
pnpm install
make db-push
make db-seed
make dev
```

Open [localhost:3000](http://localhost:3000). Set `AUTH_DEV_LOG_OTP=true` to read local sign-in codes in the dev server output. With Resend credentials configured, set it to `false` to send email.

A successful email sign-in proves mailbox access and creates a 60-day session. Approve an account after its first sign-in with `pnpm run verify-user person@example.com` or `make verify-user person@example.com`. In your database client, `users.approved` controls app access. Set it to `false` to revoke access on the next request, including access through existing tokens.

## API and MCP

- [Swagger UI](http://localhost:3000/api/docs) and [OpenAPI JSON](http://localhost:3000/api/openapi.json) are generated from the Hono route definitions. Public reference data lives under `/api/public`, the stable account API under `/api/v1`, and browser-specific endpoints under `/api/frontend`.
- Add typed routes to the domain routers in `lib/api` and chain their declarations to carry types through to the Hono client. The app applies approval checks by default. The frontend route group accepts browser sessions.
- In **Gym setup → API and MCP access**, create a token for REST and MCP. It is displayed once. Rotate or revoke it from the same section.
- Run `pnpm run mcp-docs` or `make mcp-docs` for MCP Inspector. Choose **Streamable HTTP**, set the URL to `http://localhost:3000/api/mcp`, and set the authentication header to `Authorization: Bearer <token>`. Use **Tools → List Tools**. Configure a bearer token in remote MCP clients that support custom headers.

## Workouts

The queue excludes exercises outside rotation and waits 48 hours after a set that hit any of the same muscle groups. It sorts recovered exercises by their highest muscle priority, then by least recently performed. You can select an exercise manually to record another set.

Suggestions start from the last set. Three distinct workout sessions in 30 days at or above both the suggested weight and reps unlock **Increment up**. Drag the center control or use the arrow buttons. Use the same weight unit consistently when defining equipment and recording sets. Cardio tracks seconds and meters.

Drizzle Kit is patched to read composite constraints in column order on PostgreSQL 19.

Update `fixtures/muscle-groups.json` and `public/muscles/`, then run `make db-seed` to insert or update the shared reference catalog.

## Deploy to Vercel

1. Create a [Neon PostgreSQL 19 database](https://neon.com/docs/postgresql/postgres-version-support). Point `DATABASE_URL` at the pooled connection for Vercel. Use the direct connection when running `make db-push` and `make db-seed` against Neon.
2. Configure `BETTER_AUTH_URL` to the deployment origin and set a high-entropy `BETTER_AUTH_SECRET`. Set `RESEND_API_KEY` and set `AUTH_FROM` to an address on your verified Resend domain. Give preview environments their own origin, secret and database if you enable sign-in there.
3. Use the Next.js preset and [enable Corepack](https://vercel.com/docs/package-managers) with `ENABLE_EXPERIMENTAL_COREPACK=1` to use the pinned pnpm version. Deploy. Smoke-test Resend sign-in, approve your account, and check the dashboard and MCP endpoint.

`make lint`, `make format`, `make type-check`, `make test`, and `make build` wrap the corresponding pnpm scripts.
