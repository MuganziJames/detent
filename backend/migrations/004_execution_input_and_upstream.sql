-- Persist tokenized_input_json and upstream_ref so approvals and compensations survive restarts.
ALTER TABLE executions
    ADD COLUMN IF NOT EXISTS tokenized_input_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS upstream_ref TEXT;
