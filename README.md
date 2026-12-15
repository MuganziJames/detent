# Detent

Policy-bound transaction execution for autonomous AI agents.

Detent evaluates CEL policies against fresh ERP and CRM state, coordinates approvals and upstream mutations, and produces separate Ed25519 decision and outcome receipts.

The Go backend lives in `backend/`, the React console and website in `Frontend/`, and the TypeScript client in `sdk/`.

## v1.0 core and v1.1 capabilities

- Versioned state snapshots with freshness and cross-source skew checks.
- PostgreSQL resource locks, budget reservations, durable outbox reconciliation, and idempotency.
- Human approvals followed by fresh state retrieval and policy re-evaluation.
- Conditional upstream ETag reservations for the payout workflow.
- AES-256-GCM credential storage and HTTP credential injection.
- Role-based API keys with optional agent binding and exact tool allowlists.
- Execution timelines, approval expiry, policy simulation, shadow mode, and receipt verification.

The reference adapter includes local payout and refund workflows. HTTP mode serves the selected manifest through one configured upstream. The current coordinator expects ERP invoice and CRM account state. Upstream integrations must implement that contract.

## Run locally

Use the Go version declared in `backend/go.mod` and Node.js 22.

```sh
cd backend
go run ./cmd/detent
```

Without `DATABASE_URL`, the backend uses in-memory development stores. Copy `backend/.env.example` to `backend/.env` to configure PostgreSQL and persistent keys. Startup applies the SQL files in `backend/migrations/`.

In another terminal:

```sh
cd Frontend
npm ci
npm run dev
```

The frontend defaults to `http://localhost:8080`. Set `VITE_API_URL` before building to select a hosted backend.

## Scoped API keys

Create keys through `POST /v1/api-keys` using an admin credential:

```json
{
  "tenant_id": "default",
  "name": "Refund agent",
  "role": "execute",
  "agent_id": "refund-agent",
  "allowed_tools": ["refunds.issue_refund"]
}
```

The response exposes the plaintext key once. Send it as a Bearer token. The authenticated agent identity overrides caller-supplied identity. Exact allowlists apply to both `POST /v1/execute` and MCP `tools/call`. An empty array permits no tools. An omitted or null list preserves unrestricted tool access under the key's role, including keys created before migration 009. Revoke and replace existing keys to narrow their access.

Set `DETENT_AUTH_SECRET` for authenticated hosted operation. Without it, requests without API keys use the development access path.

## HTTP execution

Set `DETENT_CONNECTOR_MODE=http` and `DETENT_HTTP_BASE_URL`. Configure the state, execute, reconcile, lock, and unlock paths listed in `backend/.env.example`. Store the upstream credential through `PUT /v1/connectors/{connector_id}/credential` using the same connector ID as `DETENT_HTTP_CONNECTOR_ID`.

The upstream receives the tokenized execution payload, including `recipient_hmac`. Map that identity to the upstream recipient in your integration. The upstream must honor the declared idempotency and conditional-write contract.

## Hosted setup

Build from `backend/Dockerfile` with `backend/` as the Docker context. The server listens on port 8080 and exposes `/healthz` and `/readyz`.

Provision a Neon PostgreSQL database and store its TLS connection string as `DATABASE_URL` in the hosting service. Generate keys once:

```sh
cd backend
go run ./cmd/detent keygen
```

Store the resulting `DETENT_GATE_PRIVATE_KEY_B64`, `DETENT_EXEC_PRIVATE_KEY_B64`, and `DETENT_VAULT_MASTER_KEY_B64` in the host's secret settings. Preserve them across deployments. Also configure persistent `DETENT_HMAC_SECRET` and `DETENT_AUTH_SECRET`.

Set backend `DETENT_CORS_ORIGINS=https://detent.netlify.app`. Set Netlify `VITE_API_URL` to the deployed HTTPS backend URL and rebuild the frontend. Configure authenticated clients before exposing operational console access. The current console API helper does not yet attach a Bearer credential.

Live hosting and frontend connection require deployment account access and remain unverified.

## Validation

```sh
cd backend
go test -race -v ./...
cd ../Frontend
npm ci
npm run build
cd ..
docker build ./backend
Frontend/node_modules/.bin/tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext sdk/src/index.ts
```

PostgreSQL integration tests require `DATABASE_URL` pointing to a disposable test database. They truncate test tables. CI provisions its own PostgreSQL service.

## License

MIT. See [LICENSE](LICENSE).
