package notifications

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"
)

type Event struct {
	EventType   string   `json:"event_type"`
	ExecutionID string   `json:"execution_id"`
	TenantID    string   `json:"tenant_id"`
	Tool        string   `json:"tool"`
	State       string   `json:"state"`
	Verdict     string   `json:"verdict,omitempty"`
	ReasonCodes []string `json:"reason_codes,omitempty"`
	OccurredAt  string   `json:"occurred_at"`
}

// WebhookNotifier delivers HMAC-SHA256 signed event notifications (Slack bridges, PagerDuty, internal alert pipelines).
type WebhookNotifier struct {
	url    string
	secret []byte
	client *http.Client
}

func NewWebhookNotifier(url string, secret []byte) *WebhookNotifier {
	return &WebhookNotifier{
		url:    url,
		secret: secret,
		client: &http.Client{Timeout: 5 * time.Second},
	}
}

func (n *WebhookNotifier) Enabled() bool {
	return n != nil && n.url != ""
}

// SignPayload computes the hex HMAC-SHA256 signature for a raw JSON webhook body.
func SignPayload(secret, body []byte) string {
	mac := hmac.New(sha256.New, secret)
	mac.Write(body)
	return "sha256=" + hex.EncodeToString(mac.Sum(nil))
}

// VerifySignature checks an incoming X-Detent-Signature header against the raw body.
func VerifySignature(secret, body []byte, sigHeader string) bool {
	expected := SignPayload(secret, body)
	return hmac.Equal([]byte(expected), []byte(sigHeader))
}

// Notify delivers with up to 3 attempts and exponential backoff (1s, 2s) for transient failures.
func (n *WebhookNotifier) Notify(ctx context.Context, ev Event) error {
	var err error
	for attempt := 0; attempt < 3; attempt++ {
		if attempt > 0 {
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(time.Duration(1<<(attempt-1)) * time.Second):
			}
		}
		if err = n.notifyOnce(ctx, ev); err == nil {
			return nil
		}
	}
	return err
}

func (n *WebhookNotifier) notifyOnce(ctx context.Context, ev Event) error {
	if !n.Enabled() {
		return nil
	}
	if ev.OccurredAt == "" {
		ev.OccurredAt = time.Now().UTC().Format(time.RFC3339Nano)
	}
	body, err := json.Marshal(ev)
	if err != nil {
		return err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, n.url, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Detent-Event", ev.EventType)
	if len(n.secret) > 0 {
		req.Header.Set("X-Detent-Signature", SignPayload(n.secret, body))
	}

	resp, err := n.client.Do(req)
	if err != nil {
		return fmt.Errorf("deliver webhook %s: %w", ev.EventType, err)
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("webhook %s returned HTTP %d", ev.EventType, resp.StatusCode)
	}
	return nil
}
