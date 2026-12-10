package policy

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sync"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type ParamOverride struct {
	TenantID  string         `json:"tenant_id"`
	PolicyID  string         `json:"policy_id"`
	Mode      Mode           `json:"mode"`
	Params    map[string]any `json:"params"`
	UpdatedBy string         `json:"updated_by"`
}

// ParamStore manages runtime per-tenant policy parameters without code redeploys.
type ParamStore interface {
	GetOverride(ctx context.Context, tenantID, policyID string) (*ParamOverride, error)
	SetOverride(ctx context.Context, override ParamOverride) error
}

// MemoryParamStore provides an in-memory fallback when PostgreSQL is not attached.
type MemoryParamStore struct {
	mu    sync.RWMutex
	items map[string]ParamOverride
}

func NewMemoryParamStore() *MemoryParamStore {
	return &MemoryParamStore{items: make(map[string]ParamOverride)}
}

func (m *MemoryParamStore) GetOverride(_ context.Context, tenantID, policyID string) (*ParamOverride, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	v, ok := m.items[tenantID+":"+policyID]
	if !ok {
		return nil, nil
	}
	cp := v
	return &cp, nil
}

func (m *MemoryParamStore) SetOverride(_ context.Context, o ParamOverride) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.items[o.TenantID+":"+o.PolicyID] = o
	return nil
}

// PGParamStore persists dynamic per-tenant policy parameter overrides in PostgreSQL.
type PGParamStore struct {
	pool *pgxpool.Pool
}

func NewPGParamStore(pool *pgxpool.Pool) *PGParamStore {
	return &PGParamStore{pool: pool}
}

func (s *PGParamStore) GetOverride(ctx context.Context, tenantID, policyID string) (*ParamOverride, error) {
	var modeStr, updatedBy string
	var rawParams []byte
	err := s.pool.QueryRow(ctx, `
		SELECT mode, params_json, updated_by
		FROM policy_params
		WHERE tenant_id = $1 AND policy_id = $2
	`, tenantID, policyID).Scan(&modeStr, &rawParams, &updatedBy)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("get policy_params: %w", err)
	}
	var params map[string]any
	if err := json.Unmarshal(rawParams, &params); err != nil {
		return nil, fmt.Errorf("unmarshal policy_params: %w", err)
	}
	return &ParamOverride{
		TenantID:  tenantID,
		PolicyID:  policyID,
		Mode:      Mode(modeStr),
		Params:    params,
		UpdatedBy: updatedBy,
	}, nil
}

func (s *PGParamStore) SetOverride(ctx context.Context, o ParamOverride) error {
	if o.Mode != ModeShadow && o.Mode != ModeEnforce {
		return fmt.Errorf("invalid policy mode %q", o.Mode)
	}
	raw, err := json.Marshal(o.Params)
	if err != nil {
		return fmt.Errorf("marshal params: %w", err)
	}
	_, err = s.pool.Exec(ctx, `
		INSERT INTO policy_params (tenant_id, policy_id, mode, params_json, updated_by, updated_at)
		VALUES ($1, $2, $3, $4, $5, NOW())
		ON CONFLICT (tenant_id, policy_id)
		DO UPDATE SET mode = EXCLUDED.mode, params_json = EXCLUDED.params_json, updated_by = EXCLUDED.updated_by, updated_at = NOW()
	`, o.TenantID, o.PolicyID, string(o.Mode), raw, o.UpdatedBy)
	if err != nil {
		return fmt.Errorf("upsert policy_params: %w", err)
	}
	return nil
}
