-- Encrypted upstream credential vault (AES-256-GCM envelope encryption).
CREATE TABLE IF NOT EXISTS vault_credentials (
    tenant_id       TEXT NOT NULL,
    connector_id    TEXT NOT NULL,
    display_name    TEXT NOT NULL DEFAULT '',
    base_url        TEXT NOT NULL DEFAULT '',
    auth_type       TEXT NOT NULL CHECK (auth_type IN ('bearer', 'basic', 'custom_header')),
    header_name     TEXT NOT NULL DEFAULT 'Authorization',
    ciphertext      BYTEA NOT NULL,
    nonce           BYTEA NOT NULL,
    key_version     INT NOT NULL DEFAULT 1,
    masked_preview  TEXT NOT NULL,
    last_probed_at  TIMESTAMPTZ,
    last_probe_ok   BOOLEAN,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at      TIMESTAMPTZ,
    PRIMARY KEY (tenant_id, connector_id)
);
