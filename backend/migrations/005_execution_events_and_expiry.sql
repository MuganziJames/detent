-- Execution transition history (timeline) and approval expiry.
CREATE TABLE IF NOT EXISTS execution_events (
    event_id     BIGSERIAL PRIMARY KEY,
    execution_id TEXT NOT NULL REFERENCES executions(execution_id),
    from_state   TEXT NOT NULL,
    to_state     TEXT NOT NULL,
    note         TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_execution_events_exec
    ON execution_events (execution_id, event_id);

ALTER TABLE executions
    ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
