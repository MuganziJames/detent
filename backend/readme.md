# Detent

**Policy-bound transaction execution infrastructure for autonomous AI.**

AI agents decide what to do. Detent sits between autonomous agents and consequential APIs—evaluating business invariants against versioned, consistency-checked state, coordinating mutations with explicit per-source concurrency guarantees, reconciling uncertain outcomes, and emitting independently verifiable decision and outcome receipts.

Detent is built for **bounded-autonomy workflows** entering production today (routine refunds, credit memos, claims adjustments, SaaS/IAM changes, and policy-gated disbursements) and scales to high-value dual-control payouts. It **integrates with** existing workflow engines (such as Temporal) and API/MCP gateways rather than replacing them.

## Why Not a 400-Line Library Inside Your Worker?

For a single internal service backed by one database, a local ACID transaction is the right answer. Detent exists as a standalone execution control plane for three reasons an in-process library cannot solve:

1. **Cross-silo invariants:** Enforcement spans third-party systems (payment rails, ERPs, CRMs, identity providers) that cannot share a database transaction.
2. **Policy governance without redeploys:** Engineers own versioned CEL policy templates in Git; Risk, Finance, and Security teams safely adjust parameterized thresholds, velocity caps, and approval rosters without shipping application code—starting in **Shadow Mode** before enabling fail-closed enforcement.
3. **Separated trust & audit boundary:** Decision signing, single-use approval consumption, and verifiable audit bundles live outside the executing agent process—uniformly across every agent framework and tool surface.

| Layer | Existing Tools & Standards | What They Solve | How Detent Complements Them |
| :--- | :--- | :--- | :--- |
| **Agent Transport** | MCP `2026-07-28` (stateless + CIMD), A2A, HTTP | Stateless tool invocation, OAuth 2.1, async task framing | MCP `2026-07-28` removed `Mcp-Session-Id`; Detent manages server-side `execution_context_id`, idempotency, and business-state binding. |
| **Access & Governance Gateways** | Kong AI Gateway, Runlayer, Mintive, Auth0, Permit.io, Formal, LangGuard | Authentication, RBAC/ABAC, MCP ACLs, rate limiting, compliance logs | Detent adds freshness- and skew-bounded cross-system state, per-source fencing, aggregate budget reservations, and timeout reconciliation. |
| **Agentic Payment Protocols** | ACP, UCP, AP2, Visa TAP, x402 | Consumer checkout, delegated shopping mandates, HTTP micropayments | Built for merchant checkout/card rails—not internal enterprise mutations across ERPs, CRMs, and payout systems. |
| **Workflow Engines** | Temporal, Restate, DBOS, Inngest | Durable workflows, Sagas, and human approvals for developer code | Detent is called from inside Temporal activities or agent loops as the policy-bound execution gate and proof layer. |

## Architecture Breakdown (Lean v1.0 Core)

```mermaid
flowchart TD
    A["AI Agents / Workflow Workers (MCP 2026-07-28 / HTTP)"] --> B["Ingress & Identity (OAuth 2.1 / Tokens, Pinned Manifests, execution_context_id)"]
    B --> C["State Engine (State Provider SDK + singleflight Pull, StateSnapshot)"]
    B --> D["Policy Engine (Embedded cel-go Templates + Risk Parameters, Shadow/Enforce Mode)"]
    C --> D
    D --> E["Execution Coordinator (Resource Partial-Index Lock, Budget Reservations, Outbox)"]
    E --> F["Connector Layer (3-Method Adapter SDK + Reference Adapters + execution_capabilities)"]
    F --> G["Upstream Systems (Payment Rails, ERPs, CRMs, Identity & Internal APIs)"]
    E --> H["Proof Engine: Decision Receipt (Signed After Pre-Commit Reservation)"]
    E --> I["Proof Engine: Outcome Receipt (Separate Ed25519 Key, Bound via decisionRef)"]
```

| Subsystem | Responsibility |
| :--- | :--- |
| **Ingress & Identity** | Authenticates callers (OAuth 2.1 / signed workload tokens), binds `(tenant_id, agent_id, principal_id)` to a Detent-managed `execution_context_id`, and validates calls against version-pinned manifests. |
| **State Engine** | Fetches external state via a thin **State Provider SDK** (pull/read-through with Go `singleflight` request coalescing in v1.0). Assembles a versioned `StateSnapshot` recording both `observed_at` (fetch time) and `source_updated_at` (when exposed upstream), enforcing `max_age_ms` and `max_source_skew_ms`. |
| **Policy Engine** | Evaluates Git-versioned CEL (`cel-go`) templates combined with Risk/Finance-owned parameters (spend limits, velocity caps, approvers) in **`shadow`** (observe-only) or **`enforce`** (fail-closed) mode. Enforces **field-level provenance** (verifying critical arguments against system-of-record fields) and Segregation of Duties (SoD). |
| **Execution Coordinator** | Narrowly scoped PostgreSQL coordinator using a **unique partial index** for durable resource-level serialization across HTTP I/O, atomic **budget reservation counters** for aggregate velocity caps, transactional outbox (`FOR UPDATE SKIP LOCKED`), durable leases, and `UNKNOWN_OUTCOME` reconciliation. |
| **Connector Layer** | Clean 3-method Go/HTTP interface (`FetchState`, `Execute`, `Reconcile`) plus turnkey reference adapters. Every adapter exposes a verified `execution_capabilities` profile declaring what the upstream API actually supports. |
| **Proof Engine** | Emits paired **Decision Receipts** (signed *after* any required pre-commit reservation succeeds) and **Outcome Receipts** (post-action, separate Ed25519 key) serialized as exact RFC 8785 (JCS) canonical JSON, verifiable offline across two layers. |

## Explicit Consistency & Execution Guarantees

### 1. Per-Source Consistency Levels (No Cross-Vendor 2PC Illusion)

Separate third-party vendors do not share an atomic commit. Detent scopes consistency levels **explicitly per source** and records the achieved level for each source in the receipt:

| Level | Exact Guarantee | Mechanism |
| :--- | :--- | :--- |
| **`OBSERVED`** | Read evaluated against a freshness- and skew-bounded snapshot; external writes may still occur after the read. | Versioned `StateSnapshot` (`max_age_ms` + `max_source_skew_ms`). |
| **`SERIALIZED`** | Detent prevents concurrent conflicting executions routed *through Detent*, even across different idempotency keys. | PostgreSQL unique partial index on `(tenant_id, resource_key) WHERE state IN ('RESERVING', 'EXECUTING', 'UNKNOWN_OUTCOME')` + atomic aggregate budget reservation counters. |
| **`FENCED`** | The specific upstream system atomically verifies expected version or reservation at its own mutation boundary. | Two-phase source-of-truth reservation (e.g., conditionally locking an ERP invoice from `approved` to `payout_locked` via `ETag`/`If-Match` *before* signing `ALLOW` and invoking the payout rail), auth-and-capture, or single-writer routing. |

If a policy requires `FENCED` on a source whose adapter only supports `OBSERVED` or `SERIALIZED`, Detent fails closed with `REFUSE` rather than silently downgrading the guarantee.

### 2. Delivery & Idempotency Semantics

Detent provides **at-least-once delivery with effectively-once effects where the upstream adapter declares verified durable idempotency and reconciliation**. Where those capabilities are absent, Detent refuses automatic retries on `UNKNOWN_OUTCOME` and escalates until external state is confirmed.

| Incoming Request Case | Coordinator Behavior |
| :--- | :--- |
| **Same key, same payload, completed** | Return the persisted original outcome without calling upstream. |
| **Same key, same payload, in progress** | Return the existing execution status (`202` / in-progress handle). |
| **Same key, different payload** | Reject immediately with `409 Conflict`. |
| **Different key, same `resource_key` in flight** | Blocked by the PostgreSQL unique partial index (`409 Conflict` / retryable lock contention). |
| **Upstream timeout (`UNKNOWN_OUTCOME`)** | Never blind-retry; keep reservations locked and invoke `adapter.Reconcile(idempotencyKey)` if supported, otherwise escalate. |

### 3. Failure Mode Matrix

| Failure Mode | Deterministic System Behavior |
| :--- | :--- |
| **Concurrent cross-entity velocity race** | Per-invoice locks cannot stop 10 concurrent agents from breaching a shared vendor cap. Detent reserves aggregate budget atomically in PostgreSQL inside the `EXECUTING` transition and releases it only on deterministic failure. |
| **Pre-commit lock vs. timeout double-pay** | Pre-commit ERP reservations run *only after* initial policy checks pass (`EVALUATING -> RESERVING -> SIGNING_DECISION -> EXECUTING`). Auto-unlocking (`release_on_failure`) runs **strictly on deterministic rejections** (e.g., HTTP 400/422)—never on `UNKNOWN_OUTCOME` timeouts. |
| **Stale state / policy drift after human approval** | Post-approval never jumps straight to execution. `AWAITING_APPROVAL` always transitions to **`RE_EVALUATING`**: fetching a fresh `StateSnapshot` and re-evaluating under the **currently active** policy version before reserving or executing. |
| **Cross-source state skew** | If `max(observed_at) - min(observed_at) > max_source_skew_ms` or any required source exceeds `max_age_ms`, Detent fails closed with **`REFUSE` (`not_assessable`)** rather than emitting a misleading `DENY`. |
| **Out-of-order / duplicate webhooks** | State transitions are strictly monotonic; delayed `pending` events cannot reopen terminal states (`COMMITTED`, `DENIED`, `REFUSED`, `COMPENSATED`). |
| **Approval replay** | Human approvals are keyed durably by `(approvalId, actionDigest, session)` and marked consumed in PostgreSQL *before* releasing a signed `ALLOW`, guaranteeing at-most-once honouring even across log rotation. |
| **Partial failure / irreversible writes** | Tools declare `reversible`, `compensatable`, or `irreversible`. Compensatable steps execute declared inverse contracts with dead-letter escalation on failure; irreversible steps require pre-commit gates. |

## State Snapshot Consistency Model

```go
type SourceVersion struct {
    SourceID         string
    Version          string
    ObservedAt       time.Time  // Detent fetch timestamp
    SourceUpdatedAt  *time.Time // Upstream write timestamp when exposed by API
    MaxAge           time.Duration
    ConsistencyLevel string     // OBSERVED | SERIALIZED | FENCED
}

type StateSnapshot struct {
    SnapshotID  string
    TenantID    string
    CapturedAt  time.Time
    Versions    []SourceVersion
    MaxSkew     time.Duration
    StateDigest string // SHA-256 over RFC 8785 canonical snapshot
}
```

## Execution State Machine vs. Receipt Verdicts

Coordinator lifecycle states and pre-action receipt verdicts are strictly separated:

- **Execution States:** `RECEIVED -> EVALUATING -> AWAITING_APPROVAL (optional) -> RE_EVALUATING -> RESERVING (optional) -> SIGNING_DECISION -> EXECUTING -> COMMITTED | DENIED | REFUSED | UNKNOWN_OUTCOME -> COMPENSATING -> COMPENSATED | ESCALATED`
- **Decision Receipt Verdicts (pre-action):** `ALLOW`, `DENY`, `REFUSE`, `ESCALATE`, `DEFER`, `OBSERVE`
- **Outcome Receipt Statuses (post-action):** `executed`, `refused`, `failed`, `partial`

## Declarative Contracts (Bounded-Autonomy Cross-System Example)

Zero vendors are hardcoded in Detent's core. The example below shows a **cross-vendor bounded-autonomy workflow** using explicit per-source consistency tiers, safe pre-commit reservation semantics, shadow/enforce mode, and field-level provenance over consistently keyed-HMAC identifiers.

### 1. Adapter & Tool Manifest (`manifests/payouts-disburse.yaml`)

```yaml
tool: payouts.disburse_invoice
manifest_version: "1.0.0"
adapter: customer-payout-adapter # implements FetchState, Execute, Reconcile
resource_key_expr: "input.invoice_id" # enforced by Postgres unique partial index
reversibility: irreversible # settled disbursements require a separate accounting adjustment

execution_capabilities:
  idempotency:
    supported: true
    strategy: provider_key
    header: Idempotency-Key
    retention_seconds: 86400
  reconciliation:
    supported: true
    strategy: lookup_by_idempotency_key
  concurrency:
    strategy: detent_serialized # payout rail does not own ERP state
  compensation:
    supported: false
  outcome_verification:
    strategy: provider_resource_lookup

pre_commit_reservation:
  # Runs only after EVALUATING passes and before SIGNING_DECISION(FENCED)
  source: erp_invoices
  action: erp.lock_invoice_for_payout # conditional write: approved -> payout_locked via ETag
  release_on_deterministic_reject: erp.unlock_invoice # NEVER auto-run on UNKNOWN_OUTCOME

state_requirements:
  consistency:
    max_source_skew_ms: 5000
    require_all_sources: true
    fail_closed: true
  sources:
    - source: erp_invoices
      max_age_ms: 30000
      required_consistency: FENCED # via pre_commit_reservation
    - source: crm_accounts
      max_age_ms: 60000
      required_consistency: OBSERVED # honestly reported as observed, not fenced
```

### 2. Deterministic Policy (`policies/payout-control.yaml`)

```yaml
policy_id: POL-BOUNDED-PAYOUT@v1
target_tool: payouts.disburse_invoice
mode: enforce # shadow (observe-only) | enforce (fail-closed)
fail_closed_on_stale_state: true

# Risk/Finance-owned parameters (editable without engineering deploy)
params:
  autonomous_ceiling_minor: 50000      # $500.00
  vendor_30d_cap_minor: 5000000        # $50,000.00 (enforced via atomic Postgres reservation)
  approvers: ["treasury-ops"]

rules:
  - id: cross_system_and_provenance_check
    expr: >
      state.erp_invoices.status == "approved" &&
      state.erp_invoices.open_dispute == false &&
      state.crm_accounts.payout_hold == false &&
      input.recipient_hmac == state.erp_invoices.verified_vendor_hmac &&
      input.amount_minor <= state.erp_invoices.payable_balance_minor &&
      (budgets.vendor_30d_reserved_minor + input.amount_minor) <= params.vendor_30d_cap_minor
    on_fail: DENY

  - id: bounded_autonomy_ceiling
    expr: input.amount_minor > params.autonomous_ceiling_minor
    on_match: ESCALATE
    approvers_ref: params.approvers
    segregation_of_duties:
      disallow_requester: true
```

### 3. Paired Decision & Outcome Receipts (`decision-receipt.json`)

Serialized as exact RFC 8785 (JCS) canonical JSON and signed with Ed25519 (only *after* required pre-commit reservations succeed):

```json
{
  "schemaVersion": "0.1.0",
  "decisionId": "dec_01JFD9A4C2",
  "decisionType": "preActionAuthorization",
  "decidedAt": "2026-12-09T08:14:22.412Z",
  "decisionMaker": { "id": "detent-gate-prod-1" },
  "agent": { "id": "ap_payout_agent" },
  "principal": { "id": "acct_hmac_7e2b91" },
  "proposedAction": {
    "actionType": "payouts.disburse_invoice",
    "method": "write",
    "parametersDigest": { "sha256": "9165c850b7e03cd5...88b4" }
  },
  "inputSnapshot": [
    { "name": "proposed_action_tokenized", "digest": { "sha256": "9165c850b7e03cd5...88b4" } },
    { "name": "state_snapshot", "digest": { "sha256": "7b21e409a8c12f01...11d2" } }
  ],
  "policyBoundary": {
    "policyEngine": "detent/cel",
    "policyId": "POL-BOUNDED-PAYOUT@v1",
    "decisionPath": "payouts/disburse_invoice/bounded_autonomy",
    "policyDigest": { "sha256": "43789b41915ae0fe...15f6" }
  },
  "evidenceRefs": [
    { "relation": "state:erp_invoices:v8821", "consistency": "FENCED", "digest": { "sha256": "3a1f..." } },
    { "relation": "state:crm_accounts:v4102", "consistency": "OBSERVED", "digest": { "sha256": "9c4d..." } }
  ],
  "decision": { "verdict": "ALLOW", "reasonCodes": ["policy_passed", "provenance_verified"] },
  "notChecked": [
    { "field": "crm_accounts_atomic_lock", "reason": "upstream CRM supports read-only OBSERVED consistency" }
  ],
  "decisionChangeConditions": [
    { "conditionType": "stateSkew", "description": "source skew > 5000ms or erp_invoices lag > 30000ms triggers REFUSE" }
  ],
  "privacy": { "rawInputsIncluded": false, "redactionProfile": "detent-fin-hmac-v1" },
  "validity": { "audience": ["detent-executor-prod-1"], "nonce": "dec_01JFD9A4C2", "expiresAt": "2026-12-09T08:19:22.412Z" }
}
```

When execution finishes, the executor signs a companion **Outcome Receipt** under a separate Ed25519 key binding `decisionRef.sha256` (the Decision Receipt's content root) to `status` (`executed`, `refused`, `failed`, `partial`) and `effectDigest`.

### Two-Layer Offline Verification (Without Storing Raw PII)

Because CEL evaluates over **consistently keyed-HMAC tokens** for PII identifiers (`recipient_hmac`) and plain integer minor units (`amount_minor`), the scrubbed evidence bundle remains directly replayable offline:

1. **Layer 1 — Cryptographic Verification:** Verifies Ed25519 signatures under separated trusted keys (`decisionMaker.id` != `executor.id`), `decisionRef` binding, exact RFC 8785 canonical bytes, and SHA-256 digest integrity.
2. **Layer 2 — Evidence Verification (when the tokenized evidence bundle is supplied):** Re-validates the `StateSnapshot` (versions, freshness, skew, per-source consistency tiers), re-evaluates the exact CEL policy + parameters against the tokenized inputs, and cross-checks external execution evidence.

## Technical Stack & Deliberate v1.0 Restraint

| Component | Technology | Engineering Rationale |
| :--- | :--- | :--- |
| **Core Runtime** | Go | Single-binary VPC deployment (or split Gate/Executor processes), strong typing for state machines and adapters, predictable concurrency. |
| **Policy Engine** | CEL (`cel-go`) | Embedded in-process, deterministic, non-Turing-complete; clean separation between Git-managed templates and Risk-managed parameters. |
| **Primary Store** | PostgreSQL (`pgx/v5`) | ACID durability for workflow state, unique partial-index resource locks, atomic budget reservations, transactional outbox (`FOR UPDATE SKIP LOCKED`), single-use approvals, and receipts. |
| **State & Execution Integration** | 3-Method Adapter SDK + Reference Adapters | Pull/read-through with Go `singleflight` coalescing avoids premature CDC and Snowflake-ERP maintenance in v1.0. |
| **API Surface** | HTTP + MCP (`2026-07-28`) | Native drop-in for stateless MCP servers, Temporal activities, and direct REST APIs. |
| **Observability** | OpenTelemetry | End-to-end traces and measured latency distributions per deployment topology. |

**Explicitly excluded from v1.0 to ship fast and prove correctness:** Kafka, Kubernetes, Redis, WASM, CDC logical-replication pipelines, `COSE_Sign1`, and external `SCITT` anchoring. Each plugs cleanly into existing module interfaces once live workloads demand them.

## Repository Structure

```text
detent/
  cmd/
    detent/              # Main server entrypoint (single-binary or split gate/executor) & verifier CLI
  internal/
    gateway/             # HTTP + MCP 2026-07-28 ingress & pinned manifest router
    identity/            # OAuth 2.1 / workload AuthN & server-side execution_context_id
    state/
      snapshots/         # StateSnapshot builder, max_age_ms & max_source_skew_ms checks
      providers/         # State Provider SDK + Go singleflight request coalescing
    policy/              # Versioned cel-go templates, Risk parameters, Shadow Mode & SoD
    execution/
      coordinator/       # Monotonic state machine, unique partial-index locks & pre-commit reservations
      budgets/           # Atomic PostgreSQL aggregate velocity & spend reservation counters
      idempotency/       # Atomic INSERT ON CONFLICT fencing & 5-case idempotency handler
      outbox/            # Transactional outbox, FOR UPDATE SKIP LOCKED workers & durable leases
      recovery/          # UNKNOWN_OUTCOME reconciliation & dead-letter operator workflow
    connectors/          # 3-method Adapter SDK, reference adapters & execution_capabilities profiles
    approvals/           # Single-use durable approval consumption & post-approval RE_EVALUATING trigger
    proofs/              # Keyed-HMAC tokenization, RFC 8785 JCS, Ed25519 receipts & 2-layer verifier
  migrations/            # PostgreSQL schema migrations
  manifests/             # Example manifests, capability profiles & CEL policies
  tests/                 # Failure-injection test suite (10 mandatory correctness scenarios)
```

## Mandatory Correctness Verification Suite

Detent does not claim production readiness for any release until automated failure-injection tests pass all 10 scenarios:

1. Two agents concurrently attempt to disburse the same `invoice_id` using *different* idempotency keys (unique partial-index `SERIALIZED` block).
2. Ten concurrent agents attempt to pay ten different invoices exceeding a shared vendor velocity cap (atomic budget reservation block).
3. External system mutates ERP state before the `RESERVING` conditional write lands (`FENCED` rejection before `SIGNING_DECISION`).
4. A state source exceeds `max_age_ms` or cross-source skew exceeds `max_source_skew_ms` (`REFUSE` / `not_assessable`).
5. An approval sits in `AWAITING_APPROVAL` while state or policy changes (`RE_EVALUATING` catches stale state / superseded policy).
6. Upstream provider executes the mutation but the HTTP response times out (`UNKNOWN_OUTCOME` keeps reservation locked -> `Reconcile`).
7. Detent process crashes mid-execution and recovers via transactional outbox + durable lease.
8. Upstream webhook arrives twice or out of order after a terminal state (monotonic state preservation).
9. A previously honoured human approval is replayed across log rotation (single-use refusal).
10. One byte is altered in a signed receipt (Layer 1 rejection) vs. full tokenized evidence bundle passes Layer 1 + Layer 2 offline replay.

## Security & Custody Model

- **Self-hosted VPC deployment:** Runs inside your perimeter backed by your PostgreSQL instance; raw transaction payloads never leave your network.
- **Logical vs. operational key separation:** Single-binary mode uses distinct Decision Maker and Executor Ed25519 keys for logical separation and receipt format compatibility; production high-assurance deployments run Gate and Executor as separate processes with isolated KMS/HSM IAM roles.
- **Benchmark-first latency:** No synthetic latency claims—overhead is measured per topology via OpenTelemetry.