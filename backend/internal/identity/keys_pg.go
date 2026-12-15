package identity

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var ErrInvalidAPIKey = errors.New("invalid or revoked api key")

type APIKey struct {
	AgentID      string    `json:"agent_id"`
	AllowedTools []string  `json:"allowed_tools"`
	KeyID        string    `json:"key_id"`
	TenantID     string    `json:"tenant_id"`
	Name         string    `json:"name"`
	Prefix       string    `json:"prefix"`
	Role         string    `json:"role"`
	CreatedAt    time.Time `json:"created_at"`
}

type CreatedAPIKey struct {
	APIKey
	PlaintextKey string `json:"plaintext_key"`
}

type KeyStore struct {
	pool *pgxpool.Pool
	mu   sync.RWMutex
	mem  map[string]APIKey // key_hash -> APIKey (used when running without PostgreSQL)
}

func NewKeyStore(pool *pgxpool.Pool) *KeyStore {
	return &KeyStore{
		pool: pool,
		mem:  make(map[string]APIKey),
	}
}

func hashKey(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

func (s *KeyStore) Create(ctx context.Context, tenantID, name, role string) (CreatedAPIKey, error) {
	return s.CreateScoped(ctx, tenantID, name, role, "", nil)
}

func (s *KeyStore) CreateScoped(ctx context.Context, tenantID, name, role, agentID string, allowedTools []string) (CreatedAPIKey, error) {
	if tenantID == "" {
		tenantID = "default"
	}
	if allowedTools != nil {
		copied := make([]string, len(allowedTools))
		copy(copied, allowedTools)
		allowedTools = copied
	}
	if name == "" {
		return CreatedAPIKey{}, errors.New("name is required")
	}
	if role != "execute" && role != "approve" && role != "admin" {
		return CreatedAPIKey{}, fmt.Errorf("invalid role %q (expected execute, approve, or admin)", role)
	}

	var idBytes [6]byte
	var secBytes [24]byte
	_, _ = rand.Read(idBytes[:])
	_, _ = rand.Read(secBytes[:])

	keyID := "key_" + hex.EncodeToString(idBytes[:])
	rawKey := "dt_live_" + hex.EncodeToString(secBytes[:])
	prefix := rawKey[:14]
	kh := hashKey(rawKey)
	now := time.Now().UTC()

	rec := APIKey{
		AgentID: agentID, AllowedTools: allowedTools,
		KeyID:     keyID,
		TenantID:  tenantID,
		Name:      name,
		Prefix:    prefix,
		Role:      role,
		CreatedAt: now,
	}

	if s.pool != nil {
		_, err := s.pool.Exec(ctx, `
			INSERT INTO api_keys (key_id, tenant_id, name, prefix, key_hash, role, agent_id, allowed_tools)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		`, rec.KeyID, rec.TenantID, rec.Name, rec.Prefix, kh, rec.Role, rec.AgentID, rec.AllowedTools)
		if err != nil {
			return CreatedAPIKey{}, fmt.Errorf("insert api key: %w", err)
		}
	} else {
		s.mu.Lock()
		s.mem[kh] = rec
		s.mu.Unlock()
	}

	return CreatedAPIKey{APIKey: rec, PlaintextKey: rawKey}, nil
}

func (s *KeyStore) List(ctx context.Context, tenantID string) ([]APIKey, error) {
	if tenantID == "" {
		tenantID = "default"
	}
	if s.pool != nil {
		rows, err := s.pool.Query(ctx, `
			SELECT key_id, tenant_id, name, prefix, role, created_at, agent_id, allowed_tools
			FROM api_keys
			WHERE tenant_id = $1 AND revoked_at IS NULL
			ORDER BY created_at DESC
			LIMIT 50
		`, tenantID)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		out := []APIKey{}
		for rows.Next() {
			var k APIKey
			if err := rows.Scan(&k.KeyID, &k.TenantID, &k.Name, &k.Prefix, &k.Role, &k.CreatedAt, &k.AgentID, &k.AllowedTools); err != nil {
				return nil, err
			}
			out = append(out, k)
		}
		return out, rows.Err()
	}

	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]APIKey, 0, len(s.mem))
	for _, k := range s.mem {
		if k.TenantID == tenantID {
			out = append(out, k)
		}
	}
	return out, nil
}

func (s *KeyStore) LookupBearer(ctx context.Context, authHeader string) (APIKey, error) {
	raw := strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	if !strings.HasPrefix(raw, "dt_live_") {
		return APIKey{}, ErrInvalidAPIKey
	}
	kh := hashKey(raw)

	if s.pool != nil {
		var k APIKey
		err := s.pool.QueryRow(ctx, `
			SELECT key_id, tenant_id, name, prefix, role, created_at, agent_id, allowed_tools
			FROM api_keys
			WHERE key_hash = $1 AND revoked_at IS NULL
		`, kh).Scan(&k.KeyID, &k.TenantID, &k.Name, &k.Prefix, &k.Role, &k.CreatedAt, &k.AgentID, &k.AllowedTools)
		if errors.Is(err, pgx.ErrNoRows) {
			return APIKey{}, ErrInvalidAPIKey
		}
		return k, err
	}

	s.mu.RLock()
	k, ok := s.mem[kh]
	s.mu.RUnlock()
	if !ok {
		return APIKey{}, ErrInvalidAPIKey
	}
	return k, nil
}

// Revoke immediately disables an API key by key_id so subsequent bearer lookups fail with 401.
func (s *KeyStore) Revoke(ctx context.Context, tenantID, keyID string) error {
	if tenantID == "" {
		tenantID = "default"
	}
	if s.pool != nil {
		tag, err := s.pool.Exec(ctx, `
			UPDATE api_keys
			SET revoked_at = NOW()
			WHERE tenant_id = $1 AND key_id = $2 AND revoked_at IS NULL
		`, tenantID, keyID)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			return ErrInvalidAPIKey
		}
		return nil
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	for kh, k := range s.mem {
		if k.TenantID == tenantID && k.KeyID == keyID {
			delete(s.mem, kh)
			return nil
		}
	}
	return ErrInvalidAPIKey
}
