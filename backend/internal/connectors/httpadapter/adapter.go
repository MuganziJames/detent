package httpadapter

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/detent-dev/detent/internal/connectors"
	"github.com/detent-dev/detent/internal/proofs"
	"github.com/detent-dev/detent/internal/vault"
)

var (
	ErrDeterministicReject   = connectors.ErrDeterministicReject
	ErrUncertainOutcome      = connectors.ErrUncertainOutcome
	ErrPreconditionFailed    = connectors.ErrPreconditionFailed
	ErrCredentialUnavailable = connectors.ErrCredentialUnavailable
)

type Config struct {
	BaseURL           string
	ConnectorID       string
	Vault             vault.Provider
	LockTemplate      string
	UnlockTemplate    string
	StateURLTemplates map[string]string // source_id -> e.g. "/v1/invoices/{resource_id}"
	ExecutePath       string            // e.g. "/v1/payouts"
	ReconcileTemplate string            // e.g. "/v1/payouts/by-key/{idempotency_key}"
	IdempotencyHeader string
	BearerToken       string
	Capabilities      connectors.ExecutionCapabilities
	Client            *http.Client
}

// Adapter implements connectors.Adapter for any real HTTP upstream API.
type Adapter struct {
	cfg    Config
	client *http.Client
}

func New(cfg Config) *Adapter {
	if cfg.IdempotencyHeader == "" {
		cfg.IdempotencyHeader = "Idempotency-Key"
	}
	client := cfg.Client
	if client == nil {
		client = &http.Client{Timeout: 10 * time.Second}
	}
	return &Adapter{cfg: cfg, client: client}
}

func (a *Adapter) Capabilities() connectors.ExecutionCapabilities {
	return a.cfg.Capabilities
}

func (a *Adapter) FetchState(ctx context.Context, req connectors.FetchStateRequest) (connectors.FetchStateResponse, error) {
	tmpl, ok := a.cfg.StateURLTemplates[req.SourceID]
	if !ok {
		return connectors.FetchStateResponse{}, fmt.Errorf("no HTTP state endpoint configured for source %q", req.SourceID)
	}
	url := a.resolveURL(strings.ReplaceAll(tmpl, "{resource_id}", url.PathEscape(req.ResourceID)))
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return connectors.FetchStateResponse{}, err
	}
	if err := a.attachAuth(ctx, httpReq, req.TenantID); err != nil {
		return connectors.FetchStateResponse{}, err
	}

	resp, err := a.client.Do(httpReq)
	if err != nil {
		return connectors.FetchStateResponse{}, fmt.Errorf("fetch state %s: %w", req.SourceID, err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return connectors.FetchStateResponse{}, err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return connectors.FetchStateResponse{}, fmt.Errorf("fetch state %s returned HTTP %d", req.SourceID, resp.StatusCode)
	}

	var data map[string]any
	if err := json.Unmarshal(body, &data); err != nil {
		return connectors.FetchStateResponse{}, fmt.Errorf("decode state %s: %w", req.SourceID, err)
	}

	version := cleanETag(resp.Header.Get("ETag"))
	if version == "" {
		if v, ok := data["version"].(string); ok && v != "" {
			version = v
		} else {
			version = proofs.SHA256Hex(body)[:16]
		}
	}

	var updatedAt *time.Time
	if lm := resp.Header.Get("Last-Modified"); lm != "" {
		if t, err := http.ParseTime(lm); err == nil {
			utc := t.UTC()
			updatedAt = &utc
		}
	}
	if updatedAt == nil {
		if rawTS, ok := data["updated_at"].(string); ok {
			if t, err := time.Parse(time.RFC3339, rawTS); err == nil {
				utc := t.UTC()
				updatedAt = &utc
			}
		}
	}

	return connectors.FetchStateResponse{
		Version:         version,
		SourceUpdatedAt: updatedAt,
		Data:            data,
	}, nil
}

func (a *Adapter) Execute(ctx context.Context, req connectors.ExecuteRequest) (connectors.ExecuteResponse, error) {
	payload, err := json.Marshal(req.Params)
	if err != nil {
		return connectors.ExecuteResponse{}, err
	}
	url := a.resolveURL(a.cfg.ExecutePath)
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(payload))
	if err != nil {
		return connectors.ExecuteResponse{}, err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set(a.cfg.IdempotencyHeader, req.IdempotencyKey)
	httpReq.Header.Set("X-Detent-Execution-Id", req.ExecutionID)
	if err := a.attachAuth(ctx, httpReq, req.TenantID); err != nil {
		return connectors.ExecuteResponse{}, err
	}

	resp, err := a.client.Do(httpReq)
	if err != nil {
		return connectors.ExecuteResponse{}, fmt.Errorf("%w: %v", ErrUncertainOutcome, err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return connectors.ExecuteResponse{}, fmt.Errorf("%w: read body: %v", ErrUncertainOutcome, err)
	}

	if resp.StatusCode >= 500 || resp.StatusCode == http.StatusRequestTimeout || resp.StatusCode == http.StatusTooManyRequests {
		return connectors.ExecuteResponse{}, fmt.Errorf("%w: HTTP %d", ErrUncertainOutcome, resp.StatusCode)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return connectors.ExecuteResponse{}, fmt.Errorf("%w: HTTP %d", ErrDeterministicReject, resp.StatusCode)
	}

	var parsed map[string]any
	_ = json.Unmarshal(body, &parsed)
	ref, _ := parsed["id"].(string)
	if ref == "" {
		ref, _ = parsed["upstream_ref"].(string)
	}
	if ref == "" {
		ref = req.IdempotencyKey
	}

	return connectors.ExecuteResponse{
		Status:       "executed",
		UpstreamRef:  ref,
		EffectDigest: proofs.SHA256Hex(body),
		RawBody:      body,
	}, nil
}

func (a *Adapter) Reconcile(ctx context.Context, tenantID, idempotencyKey string) (connectors.ReconcileResponse, error) {
	if a.cfg.ReconcileTemplate == "" {
		return connectors.ReconcileResponse{Found: false}, nil
	}
	url := a.resolveURL(strings.ReplaceAll(a.cfg.ReconcileTemplate, "{idempotency_key}", url.PathEscape(idempotencyKey)))
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return connectors.ReconcileResponse{}, err
	}
	if err := a.attachAuth(ctx, httpReq, tenantID); err != nil {
		return connectors.ReconcileResponse{}, err
	}

	resp, err := a.client.Do(httpReq)
	if err != nil {
		return connectors.ReconcileResponse{}, err
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNotFound {
		return connectors.ReconcileResponse{Found: false}, nil
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return connectors.ReconcileResponse{}, err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return connectors.ReconcileResponse{}, fmt.Errorf("reconcile returned HTTP %d", resp.StatusCode)
	}

	var parsed map[string]any
	_ = json.Unmarshal(body, &parsed)
	ref, _ := parsed["id"].(string)
	if ref == "" {
		ref, _ = parsed["upstream_ref"].(string)
	}
	status, _ := parsed["status"].(string)
	if status == "" {
		status = "executed"
	}

	return connectors.ReconcileResponse{
		Found:        true,
		Status:       status,
		UpstreamRef:  ref,
		EffectDigest: proofs.SHA256Hex(body),
	}, nil
}

func (a *Adapter) Lock(ctx context.Context, tenant, resource, version string) (string, error) {
	if a.cfg.LockTemplate == "" {
		return "", errors.New("missing lock endpoint")
	}
	path := strings.ReplaceAll(a.cfg.LockTemplate, "{resource_id}", url.PathEscape(resource))
	return a.LockConditional(ctx, tenant, path, strconv.Quote(cleanETag(version)), map[string]any{"status": "payout_locked"})
}
func (a *Adapter) Unlock(ctx context.Context, tenant, resource, version string) error {
	if a.cfg.UnlockTemplate == "" || version == "" {
		return errors.New("missing unlock endpoint or lock ETag")
	}
	path := strings.ReplaceAll(a.cfg.UnlockTemplate, "{resource_id}", url.PathEscape(resource))
	_, err := a.LockConditional(ctx, tenant, path, strconv.Quote(cleanETag(version)), map[string]any{"status": "approved"})
	return err
}

// LockConditional sends an If-Match ETag conditional write for FENCED pre-commit reservations.
func (a *Adapter) LockConditional(ctx context.Context, tenantID, path, expectedETag string, body map[string]any) (string, error) {
	raw, err := json.Marshal(body)
	if err != nil {
		return "", err
	}
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPut, a.resolveURL(path), bytes.NewReader(raw))
	if err != nil {
		return "", err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("If-Match", expectedETag)
	if err := a.attachAuth(ctx, httpReq, tenantID); err != nil {
		return "", err
	}

	resp, err := a.client.Do(httpReq)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, resp.Body)

	if resp.StatusCode == http.StatusPreconditionFailed || resp.StatusCode == http.StatusConflict {
		return "", ErrPreconditionFailed
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("conditional lock returned HTTP %d", resp.StatusCode)
	}
	return cleanETag(resp.Header.Get("ETag")), nil
}

// cleanETag strips an optional HTTP weak validator prefix (W/) and surrounding quotes.
func cleanETag(raw string) string {
	s := strings.TrimSpace(raw)
	if strings.HasPrefix(s, "W/") || strings.HasPrefix(s, "w/") {
		s = s[2:]
	}
	return strings.Trim(strings.TrimSpace(s), `"`)
}

func (a *Adapter) resolveURL(pathOrURL string) string {
	if strings.HasPrefix(pathOrURL, "http://") || strings.HasPrefix(pathOrURL, "https://") {
		return pathOrURL
	}
	return strings.TrimRight(a.cfg.BaseURL, "/") + "/" + strings.TrimLeft(pathOrURL, "/")
}

func (a *Adapter) attachAuth(ctx context.Context, req *http.Request, tenantID string) error {
	if tenantID != "" {
		req.Header.Set("X-Detent-Tenant-Id", tenantID)
	}
	if a.cfg.Vault != nil && a.cfg.ConnectorID != "" {
		cred, err := a.cfg.Vault.Resolve(ctx, tenantID, a.cfg.ConnectorID)
		if err != nil {
			return fmt.Errorf("%w: %v", ErrCredentialUnavailable, err)
		}
		req.Header.Set(cred.HeaderName, cred.HeaderValue)
		return nil
	}
	if a.cfg.BearerToken != "" {
		req.Header.Set("Authorization", "Bearer "+a.cfg.BearerToken)
	}
	return nil
}
