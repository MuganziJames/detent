package identity

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"strings"
	"time"
)

var (
	ErrMissingToken = errors.New("missing bearer workload token")
	ErrInvalidToken = errors.New("invalid or expired workload token")
)

type WorkloadClaims struct {
	TenantID    string `json:"tenant_id"`
	AgentID     string `json:"agent_id"`
	PrincipalID string `json:"principal_id"`
	Exp         int64  `json:"exp"`
}

// SignWorkloadToken issues a compact HMAC-SHA256 signed workload token (payloadB64.sigB64).
func SignWorkloadToken(claims WorkloadClaims, secret []byte) (string, error) {
	raw, err := json.Marshal(claims)
	if err != nil {
		return "", err
	}
	payload := base64.RawURLEncoding.EncodeToString(raw)
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(payload))
	sig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return payload + "." + sig, nil
}

// VerifyWorkloadToken validates signature and expiration and returns a verified CallerContext.
func VerifyWorkloadToken(authHeader string, secret []byte, now time.Time) (CallerContext, error) {
	if !strings.HasPrefix(authHeader, "Bearer ") {
		return CallerContext{}, ErrMissingToken
	}
	token := strings.TrimPrefix(authHeader, "Bearer ")
	payload, sigB64, ok := strings.Cut(token, ".")
	if !ok {
		return CallerContext{}, ErrInvalidToken
	}

	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(payload))
	expected := mac.Sum(nil)
	actual, err := base64.RawURLEncoding.DecodeString(sigB64)
	if err != nil || !hmac.Equal(expected, actual) {
		return CallerContext{}, ErrInvalidToken
	}

	raw, err := base64.RawURLEncoding.DecodeString(payload)
	if err != nil {
		return CallerContext{}, ErrInvalidToken
	}
	var claims WorkloadClaims
	if err := json.Unmarshal(raw, &claims); err != nil {
		return CallerContext{}, ErrInvalidToken
	}
	if claims.Exp > 0 && now.Unix() > claims.Exp {
		return CallerContext{}, ErrInvalidToken
	}
	return CallerContext{
		TenantID:    claims.TenantID,
		AgentID:     claims.AgentID,
		PrincipalID: claims.PrincipalID,
	}, nil
}
