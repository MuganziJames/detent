-- Detent v1.0 Core PostgreSQL Schema
-- Enforces monotonic execution states, unique partial-index resource serialization,
-- atomic aggregate budget reservations, single-use approvals, transactional outbox, and receipts.

CREATE TABLE IF NOT EXISTS executions (
    execution_id         TEXT PRIMARY KEY,
    tenant_id            TEXT NOT NULL,
    execution_context_id TEXT NOT NULL,
    agent_id             TEXT NOT NULL,
    principal_id         TEXT NOT NULL,
    tool_name            TEXT NOT NULL,
    manifest_version     TEXT NOT NULL,
    resource_key         TEXT NOT NULL,
    idempotency_key      TEXT NOT NULL,
    payload_digest       TEXT NOT NULL,
    state                TEXT NOT NULL CHECK (state IN (
        'RECEIVED',
        'EVALUATING',
        'AWAITING_APPROVAL',
        'RE_EVALUATING',
        'RESERVING',
        'SIGNING_DECISION',
        'EXECUTING',
        'COMMITTED',
        'DENIED',
        'REFUSED',
        'UNKNOWN_OUTCOME',
        'COMPENSATING',
        'COMPENSATED',
        'ESCALATED'
    )),
    decision_receipt_id  TEXT,
    outcome_receipt_id   TEXT,
    last_error           TEXT,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, idempotency_key)
);

-- Durable resource-level serialization across HTTP I/O (SERIALIZED consistency).
-- Prevents concurrent conflicting executions on the same resource_key even across different idempotency keys.
CREATE UNIQUE INDEX IF NOT EXISTS idx_executions_active_resource_lock
    ON executions (tenant_id, resource_key)
    WHERE state IN ('RESERVING', 'SIGNING_DECISION', 'EXECUTING', 'UNKNOWN_OUTCOME', 'COMPENSATING');

CREATE INDEX IF NOT EXISTS idx_executions_tenant_state
    ON executions (tenant_id, state, updated_at DESC);

-- Atomic aggregate velocity & spend reservation counters (e.g., vendor 30-day caps).
CREATE TABLE IF NOT EXISTS budget_buckets (
    tenant_id       TEXT NOT NULL,
    bucket_key      TEXT NOT NULL,
    window_start    TIMESTAMPTZ NOT NULL,
    window_end      TIMESTAMPTZ NOT NULL,
    limit_minor     BIGINT NOT NULL CHECK (limit_minor >= 0),
    reserved_minor  BIGINT NOT NULL DEFAULT 0 CHECK (reserved_minor >= 0),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, bucket_key, window_start)
);

CREATE TABLE IF NOT EXISTS budget_reservations (
    reservation_id  TEXT PRIMARY KEY,
    execution_id    TEXT NOT NULL REFERENCES executions(execution_id),
    tenant_id       TEXT NOT NULL,
    bucket_key      TEXT NOT NULL,
    window_start    TIMESTAMPTZ NOT NULL,
    amount_minor    BIGINT NOT NULL CHECK (amount_minor > 0),
    status          TEXT NOT NULL CHECK (status IN ('RESERVED', 'COMMITTED', 'RELEASED')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Single-use durable human approvals (at-most-once honouring, immune to replay).
CREATE TABLE IF NOT EXISTS approvals (
    approval_id       TEXT NOT NULL,
    action_digest     TEXT NOT NULL,
    session_id        TEXT NOT NULL,
    execution_id      TEXT NOT NULL REFERENCES executions(execution_id),
    tenant_id         TEXT NOT NULL,
    approver_id       TEXT NOT NULL,
    requester_id      TEXT NOT NULL,
    decision          TEXT NOT NULL CHECK (decision IN ('APPROVED', 'REJECTED')),
    consumed_at       TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (approval_id, action_digest, session_id)
);

-- Transactional outbox for durable execution, reconciliation, and compensation workers.
CREATE TABLE IF NOT EXISTS outbox_jobs (
    job_id          TEXT PRIMARY KEY,
    execution_id    TEXT NOT NULL REFERENCES executions(execution_id),
    tenant_id       TEXT NOT NULL,
    job_type        TEXT NOT NULL CHECK (job_type IN ('EXECUTE', 'RECONCILE', 'COMPENSATE', 'RELEASE_RESERVATION')),
    payload_json    JSONB NOT NULL,
    status          TEXT NOT NULL CHECK (status IN ('PENDING', 'LEASED', 'COMPLETED', 'DEAD_LETTER')),
    attempts        INT NOT NULL DEFAULT 0,
    max_attempts    INT NOT NULL DEFAULT 5,
    lease_owner     TEXT,
    lease_until     TIMESTAMPTZ,
    run_after       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_error      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_outbox_pending
    ON outbox_jobs (status, run_after)
    WHERE status IN ('PENDING', 'LEASED');

-- Immutable paired Decision Receipts (pre-action) and Outcome Receipts (post-action).
CREATE TABLE IF NOT EXISTS receipts (
    receipt_id      TEXT PRIMARY KEY,
    tenant_id       TEXT NOT NULL,
    execution_id    TEXT NOT NULL REFERENCES executions(execution_id),
    receipt_type    TEXT NOT NULL CHECK (receipt_type IN ('DECISION', 'OUTCOME')),
    decision_ref    TEXT,
    signer_id       TEXT NOT NULL,
    canonical_json  TEXT NOT NULL,
    content_sha256  TEXT NOT NULL,
    signature_b64   TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_receipts_execution
    ON receipts (execution_id, receipt_type);
