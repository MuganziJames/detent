-- Upgrade existing databases: widen active resource lock partial index and store display amount_minor.
DROP INDEX IF EXISTS idx_executions_active_resource_lock;
CREATE UNIQUE INDEX IF NOT EXISTS idx_executions_active_resource_lock
    ON executions (tenant_id, resource_key)
    WHERE state IN ('RESERVING', 'SIGNING_DECISION', 'EXECUTING', 'UNKNOWN_OUTCOME', 'COMPENSATING');

ALTER TABLE executions
    ADD COLUMN IF NOT EXISTS amount_minor BIGINT NOT NULL DEFAULT 0;
