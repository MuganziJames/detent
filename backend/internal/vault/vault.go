package vault

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrCredentialNotFound    = errors.New("vault credential not found")
	ErrCredentialRevoked     = errors.New("vault credential is revoked")
	ErrInvalidVaultMasterKey = errors.New("vault master key must be 32 bytes (AES-256)")
)

type AuthType string

const (
	AuthBearer AuthType = "bearer"
	AuthBasic  AuthType = "basic"
	AuthHeader AuthType = "custom_header"
)

// ResolvedCredential exists only in memory during outbound HTTP request signing.
type ResolvedCredential struct {
	ConnectorID string
	BaseURL     string
	AuthType    AuthType
	HeaderName  string
	HeaderValue string
	KeyVersion  int
}

// ConnectorStatus is safe to return to the Console UI (never includes plaintext or ciphertext).
type ConnectorStatus struct {
	ConnectorID   string     `json:"connector_id"`
	DisplayName   string     `json:"display_name"`
	BaseURL       string     `json:"base_url"`
	AuthType      AuthType   `json:"auth_type"`
	HeaderName    string     `json:"header_name"`
	MaskedPreview string     `json:"masked_preview"`
	Configured    bool       `json:"configured"`
	Revoked       bool       `json:"revoked"`
	KeyVersion    int        `json:"key_version"`
	LastProbedAt  *time.Time `json:"last_probed_at,omitempty"`
	LastProbeOK   *bool      `json:"last_probe_ok,omitempty"`
	UpdatedAt     *time.Time `json:"updated_at,omitempty"`
}

type UpsertInput struct {
	TenantID    string
	ConnectorID string
	DisplayName string
	BaseURL     string
	AuthType    AuthType
	HeaderName  string
	Plaintext   string
}

type ProbeResult struct {
	ConnectorID string `json:"connector_id"`
	OK          bool   `json:"ok"`
	StatusCode  int    `json:"status_code"`
	LatencyMs   int64  `json:"latency_ms"`
	Message     string `json:"message"`
}

type Provider interface {
	Resolve(ctx context.Context, tenantID, connectorID string) (ResolvedCredential, error)
	Upsert(ctx context.Context, in UpsertInput) (ConnectorStatus, error)
	Revoke(ctx context.Context, tenantID, connectorID string) error
	List(ctx context.Context, tenantID string) ([]ConnectorStatus, error)
	Probe(ctx context.Context, tenantID, connectorID string) (ProbeResult, error)
}

type memEntry struct {
	displayName   string
	baseURL       string
	authType      AuthType
	headerName    string
	ciphertext    []byte
	nonce         []byte
	keyVersion    int
	maskedPreview string
	lastProbedAt  *time.Time
	lastProbeOK   *bool
	updatedAt     time.Time
	revoked       bool
}

// Store implements Provider using AES-256-GCM envelope encryption backed by PostgreSQL
// (with thread-safe in-memory storage when pool is nil).
type Store struct {
	pool      *pgxpool.Pool
	aead      cipher.AEAD
	httpProbe *http.Client
	mu        sync.RWMutex
	mem       map[string]*memEntry
}

// LoadOrGenerateMasterKey reads a base64-encoded 32-byte key from envVar, or generates an ephemeral one.
func LoadOrGenerateMasterKey(envVar string) ([]byte, bool, error) {
	raw := strings.TrimSpace(os.Getenv(envVar))
	if raw != "" {
		b, err := base64.StdEncoding.DecodeString(raw)
		if err != nil {
			return nil, false, fmt.Errorf("%s decode: %w", envVar, err)
		}
		if len(b) != 32 {
			return nil, false, ErrInvalidVaultMasterKey
		}
		return b, true, nil
	}
	b := make([]byte, 32)
	if _, err := io.ReadFull(rand.Reader, b); err != nil {
		return nil, false, err
	}
	return b, false, nil
}

func NewStore(pool *pgxpool.Pool, masterKey []byte) (*Store, error) {
	if len(masterKey) != 32 {
		return nil, ErrInvalidVaultMasterKey
	}
	block, err := aes.NewCipher(masterKey)
	if err != nil {
		return nil, err
	}
	aead, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	return &Store{
		pool:      pool,
		aead:      aead,
		httpProbe: &http.Client{Timeout: 5 * time.Second},
		mem:       make(map[string]*memEntry),
	}, nil
}

func (s *Store) SetPool(pool *pgxpool.Pool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.pool = pool
}

// MaskSecret preserves a short prefix and the final 4 characters while redacting the secret body.
func MaskSecret(secret string) string {
	trimmed := strings.TrimSpace(secret)
	if len(trimmed) <= 8 {
		return "••••••••"
	}
	prefixLen := 4
	if idx := strings.Index(trimmed, "_"); idx > 0 && idx < 10 {
		prefixLen = idx + 1
		if second := strings.Index(trimmed[prefixLen:], "_"); second > 0 && prefixLen+second+1 < len(trimmed)-4 {
			prefixLen = prefixLen + second + 1
		}
	}
	if prefixLen+4 >= len(trimmed) {
		prefixLen = 3
	}
	return trimmed[:prefixLen] + "••••" + trimmed[len(trimmed)-4:]
}

func (s *Store) aad(tenantID, connectorID string) []byte {
	return []byte(tenantID + ":" + connectorID)
}

func (s *Store) encrypt(tenantID, connectorID, plaintext string) (ciphertext, nonce []byte, err error) {
	nonce = make([]byte, s.aead.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return nil, nil, err
	}
	ct := s.aead.Seal(nil, nonce, []byte(plaintext), s.aad(tenantID, connectorID))
	return ct, nonce, nil
}

func (s *Store) decrypt(tenantID, connectorID string, ciphertext, nonce []byte) (string, error) {
	pt, err := s.aead.Open(nil, nonce, ciphertext, s.aad(tenantID, connectorID))
	if err != nil {
		return "", fmt.Errorf("vault decrypt failed: %w", err)
	}
	return string(pt), nil
}

func formatHeader(authType AuthType, headerName, secret string) (string, string) {
	switch authType {
	case AuthBasic:
		if headerName == "" {
			headerName = "Authorization"
		}
		if strings.HasPrefix(secret, "Basic ") {
			return headerName, secret
		}
		return headerName, "Basic " + base64.StdEncoding.EncodeToString([]byte(secret))
	case AuthHeader:
		if headerName == "" {
			headerName = "X-API-Key"
		}
		return headerName, secret
	default:
		if headerName == "" {
			headerName = "Authorization"
		}
		if strings.HasPrefix(secret, "Bearer ") {
			return headerName, secret
		}
		return headerName, "Bearer " + secret
	}
}

func (s *Store) Upsert(ctx context.Context, in UpsertInput) (ConnectorStatus, error) {
	if in.TenantID == "" {
		in.TenantID = "default"
	}
	in.ConnectorID = strings.TrimSpace(in.ConnectorID)
	if in.ConnectorID == "" {
		return ConnectorStatus{}, errors.New("connector_id is required")
	}
	if strings.TrimSpace(in.Plaintext) == "" {
		return ConnectorStatus{}, errors.New("credential secret is required")
	}
	if in.AuthType == "" {
		in.AuthType = AuthBearer
	}
	if in.AuthType != AuthBearer && in.AuthType != AuthBasic && in.AuthType != AuthHeader {
		return ConnectorStatus{}, fmt.Errorf("unsupported auth_type %q", in.AuthType)
	}
	if in.HeaderName == "" {
		if in.AuthType == AuthHeader {
			in.HeaderName = "X-API-Key"
		} else {
			in.HeaderName = "Authorization"
		}
	}
	if in.DisplayName == "" {
		in.DisplayName = in.ConnectorID
	}

	ct, nonce, err := s.encrypt(in.TenantID, in.ConnectorID, in.Plaintext)
	if err != nil {
		return ConnectorStatus{}, err
	}
	masked := MaskSecret(in.Plaintext)
	now := time.Now().UTC()

	s.mu.RLock()
	pool := s.pool
	s.mu.RUnlock()

	if pool != nil {
		var keyVersion int
		err := pool.QueryRow(ctx, `
			INSERT INTO vault_credentials (
				tenant_id, connector_id, display_name, base_url, auth_type, header_name,
				ciphertext, nonce, key_version, masked_preview, updated_at, revoked_at
			) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 1, $9, NOW(), NULL)
			ON CONFLICT (tenant_id, connector_id) DO UPDATE
			SET display_name   = CASE WHEN EXCLUDED.display_name <> '' THEN EXCLUDED.display_name ELSE vault_credentials.display_name END,
			    base_url       = CASE WHEN EXCLUDED.base_url <> '' THEN EXCLUDED.base_url ELSE vault_credentials.base_url END,
			    auth_type      = EXCLUDED.auth_type,
			    header_name    = EXCLUDED.header_name,
			    ciphertext     = EXCLUDED.ciphertext,
			    nonce          = EXCLUDED.nonce,
			    key_version    = vault_credentials.key_version + 1,
			    masked_preview = EXCLUDED.masked_preview,
			    updated_at     = NOW(),
			    revoked_at     = NULL
			RETURNING key_version
		`, in.TenantID, in.ConnectorID, in.DisplayName, in.BaseURL, string(in.AuthType), in.HeaderName, ct, nonce, masked).Scan(&keyVersion)
		if err != nil {
			return ConnectorStatus{}, fmt.Errorf("upsert vault credential: %w", err)
		}
		return ConnectorStatus{
			ConnectorID:   in.ConnectorID,
			DisplayName:   in.DisplayName,
			BaseURL:       in.BaseURL,
			AuthType:      in.AuthType,
			HeaderName:    in.HeaderName,
			MaskedPreview: masked,
			Configured:    true,
			KeyVersion:    keyVersion,
			UpdatedAt:     &now,
		}, nil
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	key := in.TenantID + ":" + in.ConnectorID
	ver := 1
	if prev, ok := s.mem[key]; ok {
		ver = prev.keyVersion + 1
		if in.BaseURL == "" {
			in.BaseURL = prev.baseURL
		}
	}
	s.mem[key] = &memEntry{
		displayName:   in.DisplayName,
		baseURL:       in.BaseURL,
		authType:      in.AuthType,
		headerName:    in.HeaderName,
		ciphertext:    ct,
		nonce:         nonce,
		keyVersion:    ver,
		maskedPreview: masked,
		updatedAt:     now,
	}
	return ConnectorStatus{
		ConnectorID:   in.ConnectorID,
		DisplayName:   in.DisplayName,
		BaseURL:       in.BaseURL,
		AuthType:      in.AuthType,
		HeaderName:    in.HeaderName,
		MaskedPreview: masked,
		Configured:    true,
		KeyVersion:    ver,
		UpdatedAt:     &now,
	}, nil
}

func (s *Store) Resolve(ctx context.Context, tenantID, connectorID string) (ResolvedCredential, error) {
	if tenantID == "" {
		tenantID = "default"
	}
	s.mu.RLock()
	pool := s.pool
	s.mu.RUnlock()

	if pool != nil {
		var baseURL, authType, headerName string
		var ct, nonce []byte
		var keyVersion int
		var revokedAt *time.Time
		err := pool.QueryRow(ctx, `
			SELECT base_url, auth_type, header_name, ciphertext, nonce, key_version, revoked_at
			FROM vault_credentials
			WHERE tenant_id = $1 AND connector_id = $2
		`, tenantID, connectorID).Scan(&baseURL, &authType, &headerName, &ct, &nonce, &keyVersion, &revokedAt)
		if errors.Is(err, pgx.ErrNoRows) {
			return ResolvedCredential{}, ErrCredentialNotFound
		}
		if err != nil {
			return ResolvedCredential{}, err
		}
		if revokedAt != nil {
			return ResolvedCredential{}, ErrCredentialRevoked
		}
		secret, err := s.decrypt(tenantID, connectorID, ct, nonce)
		if err != nil {
			return ResolvedCredential{}, err
		}
		hName, hVal := formatHeader(AuthType(authType), headerName, secret)
		return ResolvedCredential{
			ConnectorID: connectorID,
			BaseURL:     baseURL,
			AuthType:    AuthType(authType),
			HeaderName:  hName,
			HeaderValue: hVal,
			KeyVersion:  keyVersion,
		}, nil
	}

	s.mu.RLock()
	e, ok := s.mem[tenantID+":"+connectorID]
	s.mu.RUnlock()
	if !ok {
		return ResolvedCredential{}, ErrCredentialNotFound
	}
	if e.revoked {
		return ResolvedCredential{}, ErrCredentialRevoked
	}
	secret, err := s.decrypt(tenantID, connectorID, e.ciphertext, e.nonce)
	if err != nil {
		return ResolvedCredential{}, err
	}
	hName, hVal := formatHeader(e.authType, e.headerName, secret)
	return ResolvedCredential{
		ConnectorID: connectorID,
		BaseURL:     e.baseURL,
		AuthType:    e.authType,
		HeaderName:  hName,
		HeaderValue: hVal,
		KeyVersion:  e.keyVersion,
	}, nil
}

func (s *Store) Revoke(ctx context.Context, tenantID, connectorID string) error {
	if tenantID == "" {
		tenantID = "default"
	}
	s.mu.RLock()
	pool := s.pool
	s.mu.RUnlock()

	if pool != nil {
		tag, err := pool.Exec(ctx, `
			UPDATE vault_credentials
			SET revoked_at = NOW(), updated_at = NOW()
			WHERE tenant_id = $1 AND connector_id = $2 AND revoked_at IS NULL
		`, tenantID, connectorID)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			return ErrCredentialNotFound
		}
		return nil
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	e, ok := s.mem[tenantID+":"+connectorID]
	if !ok {
		return ErrCredentialNotFound
	}
	e.revoked = true
	return nil
}

var defaultCatalog = []ConnectorStatus{
	{ConnectorID: "payments-rail", DisplayName: "Payments Rail (Payouts & Refunds)", AuthType: AuthBearer, HeaderName: "Authorization"},
	{ConnectorID: "erp-invoices", DisplayName: "Finance System (ERP Invoices)", AuthType: AuthBearer, HeaderName: "Authorization"},
	{ConnectorID: "crm-accounts", DisplayName: "Customer Records (CRM Accounts)", AuthType: AuthHeader, HeaderName: "X-API-Key"},
}

func (s *Store) List(ctx context.Context, tenantID string) ([]ConnectorStatus, error) {
	if tenantID == "" {
		tenantID = "default"
	}
	byID := make(map[string]ConnectorStatus, len(defaultCatalog))
	order := make([]string, 0, len(defaultCatalog)+4)
	for _, d := range defaultCatalog {
		byID[d.ConnectorID] = d
		order = append(order, d.ConnectorID)
	}

	s.mu.RLock()
	pool := s.pool
	s.mu.RUnlock()

	if pool != nil {
		rows, err := pool.Query(ctx, `
			SELECT connector_id, display_name, base_url, auth_type, header_name, masked_preview,
			       key_version, last_probed_at, last_probe_ok, updated_at, revoked_at
			FROM vault_credentials
			WHERE tenant_id = $1
			ORDER BY connector_id
		`, tenantID)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		for rows.Next() {
			var cs ConnectorStatus
			var authStr string
			var updatedAt time.Time
			var revokedAt *time.Time
			if err := rows.Scan(
				&cs.ConnectorID, &cs.DisplayName, &cs.BaseURL, &authStr, &cs.HeaderName, &cs.MaskedPreview,
				&cs.KeyVersion, &cs.LastProbedAt, &cs.LastProbeOK, &updatedAt, &revokedAt,
			); err != nil {
				return nil, err
			}
			cs.AuthType = AuthType(authStr)
			cs.Revoked = revokedAt != nil
			cs.Configured = !cs.Revoked
			cs.UpdatedAt = &updatedAt
			if _, exists := byID[cs.ConnectorID]; !exists {
				order = append(order, cs.ConnectorID)
			}
			byID[cs.ConnectorID] = cs
		}
		if err := rows.Err(); err != nil {
			return nil, err
		}
	} else {
		s.mu.RLock()
		prefix := tenantID + ":"
		for k, e := range s.mem {
			if !strings.HasPrefix(k, prefix) {
				continue
			}
			cid := strings.TrimPrefix(k, prefix)
			up := e.updatedAt
			cs := ConnectorStatus{
				ConnectorID:   cid,
				DisplayName:   e.displayName,
				BaseURL:       e.baseURL,
				AuthType:      e.authType,
				HeaderName:    e.headerName,
				MaskedPreview: e.maskedPreview,
				Configured:    !e.revoked,
				Revoked:       e.revoked,
				KeyVersion:    e.keyVersion,
				LastProbedAt:  e.lastProbedAt,
				LastProbeOK:   e.lastProbeOK,
				UpdatedAt:     &up,
			}
			if _, exists := byID[cid]; !exists {
				order = append(order, cid)
			}
			byID[cid] = cs
		}
		s.mu.RUnlock()
	}

	out := make([]ConnectorStatus, 0, len(order))
	for _, cid := range order {
		out = append(out, byID[cid])
	}
	return out, nil
}

func (s *Store) Probe(ctx context.Context, tenantID, connectorID string) (ProbeResult, error) {
	if tenantID == "" {
		tenantID = "default"
	}
	start := time.Now()
	cred, err := s.Resolve(ctx, tenantID, connectorID)
	if err != nil {
		return ProbeResult{
			ConnectorID: connectorID,
			OK:          false,
			StatusCode:  0,
			LatencyMs:   time.Since(start).Milliseconds(),
			Message:     err.Error(),
		}, nil
	}

	res := ProbeResult{ConnectorID: connectorID, OK: true, StatusCode: 200, Message: "Vault decryption verified (local sandbox mode)"}
	if cred.BaseURL != "" {
		req, reqErr := http.NewRequestWithContext(ctx, http.MethodGet, cred.BaseURL, nil)
		if reqErr != nil {
			res.OK = false
			res.StatusCode = 0
			res.Message = reqErr.Error()
		} else {
			req.Header.Set(cred.HeaderName, cred.HeaderValue)
			resp, doErr := s.httpProbe.Do(req)
			if doErr != nil {
				res.OK = false
				res.StatusCode = 0
				res.Message = doErr.Error()
			} else {
				_, _ = io.Copy(io.Discard, resp.Body)
				resp.Body.Close()
				res.StatusCode = resp.StatusCode
				res.OK = resp.StatusCode >= 200 && resp.StatusCode < 400
				res.Message = fmt.Sprintf("Upstream responded HTTP %d", resp.StatusCode)
			}
		}
	}
	res.LatencyMs = time.Since(start).Milliseconds()

	s.recordProbe(ctx, tenantID, connectorID, res.OK)
	return res, nil
}

func (s *Store) recordProbe(ctx context.Context, tenantID, connectorID string, ok bool) {
	now := time.Now().UTC()
	s.mu.RLock()
	pool := s.pool
	s.mu.RUnlock()
	if pool != nil {
		_, _ = pool.Exec(ctx, `
			UPDATE vault_credentials
			SET last_probed_at = $1, last_probe_ok = $2
			WHERE tenant_id = $3 AND connector_id = $4
		`, now, ok, tenantID, connectorID)
		return
	}
	s.mu.Lock()
	if e, exists := s.mem[tenantID+":"+connectorID]; exists {
		e.lastProbedAt = &now
		e.lastProbeOK = &ok
	}
	s.mu.Unlock()
}
