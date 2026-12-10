package proofs

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
)

type PGStore struct {
	pool *pgxpool.Pool
}

func NewPGStore(pool *pgxpool.Pool) *PGStore {
	return &PGStore{pool: pool}
}

func (s *PGStore) Save(ctx context.Context, tenantID, executionID string, decisionRef *string, r SignedReceipt) error {
	_, err := s.pool.Exec(ctx, `
		INSERT INTO receipts (
			receipt_id, tenant_id, execution_id, receipt_type, decision_ref,
			signer_id, canonical_json, content_sha256, signature_b64
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
	`,
		r.ReceiptID, tenantID, executionID, r.ReceiptType, decisionRef,
		r.SignerID, string(r.CanonicalJSON), r.ContentSHA256, r.SignatureB64,
	)
	if err != nil {
		return fmt.Errorf("save receipt %s: %w", r.ReceiptID, err)
	}
	return nil
}

func (s *PGStore) GetByExecution(ctx context.Context, executionID string) ([]SignedReceipt, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT receipt_id, receipt_type, signer_id, canonical_json, content_sha256, signature_b64, created_at
		FROM receipts
		WHERE execution_id = $1
		ORDER BY created_at ASC
	`, executionID)
	if err != nil {
		return nil, fmt.Errorf("query receipts: %w", err)
	}
	defer rows.Close()

	var out []SignedReceipt
	for rows.Next() {
		var r SignedReceipt
		var canonicalStr string
		if err := rows.Scan(&r.ReceiptID, &r.ReceiptType, &r.SignerID, &canonicalStr, &r.ContentSHA256, &r.SignatureB64, &r.IssuedAt); err != nil {
			return nil, err
		}
		r.CanonicalJSON = []byte(canonicalStr)
		out = append(out, r)
	}
	return out, rows.Err()
}
