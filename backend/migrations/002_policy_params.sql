-- Dynamic per-tenant policy parameters & shadow/enforce mode overrides.
-- Allows Risk, Finance, and Security teams to adjust thresholds, velocity caps,
-- and approval rosters without redeploying application code or editing Git templates.

CREATE TABLE IF NOT EXISTS policy_params (
    tenant_id   TEXT NOT NULL,
    policy_id   TEXT NOT NULL,
    mode        TEXT NOT NULL CHECK (mode IN ('shadow', 'enforce')),
    params_json JSONB NOT NULL,
    updated_by  TEXT NOT NULL,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, policy_id)
);
