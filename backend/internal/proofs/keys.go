package proofs

import (
	"crypto/ed25519"
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"os"
	"strings"
)

// KeyDescriptor is returned by GET /v1/keys so auditors and CLI verifiers can
// verify Decision and Outcome receipts offline under separated public keys.
type KeyDescriptor struct {
	SignerID     string `json:"signer_id"`
	Role         string `json:"role"`
	Algorithm    string `json:"algorithm"`
	PublicKeyB64 string `json:"public_key_b64"`
}

// ParseEd25519PrivateKeyB64 accepts either a 32-byte seed or a 64-byte private key, base64 encoded.
func ParseEd25519PrivateKeyB64(b64 string) (ed25519.PublicKey, ed25519.PrivateKey, error) {
	raw, err := base64.StdEncoding.DecodeString(strings.TrimSpace(b64))
	if err != nil {
		return nil, nil, fmt.Errorf("decode ed25519 key: %w", err)
	}
	switch len(raw) {
	case ed25519.SeedSize:
		priv := ed25519.NewKeyFromSeed(raw)
		return priv.Public().(ed25519.PublicKey), priv, nil
	case ed25519.PrivateKeySize:
		priv := ed25519.PrivateKey(raw)
		return priv.Public().(ed25519.PublicKey), priv, nil
	default:
		return nil, nil, fmt.Errorf("invalid ed25519 key length %d (expected 32-byte seed or 64-byte private key)", len(raw))
	}
}

// LoadOrGenerateKeyPair loads an Ed25519 keypair from envVar if set, otherwise generates an ephemeral pair.
func LoadOrGenerateKeyPair(envVar string) (ed25519.PublicKey, ed25519.PrivateKey, bool, error) {
	val := strings.TrimSpace(os.Getenv(envVar))
	if val != "" {
		pub, priv, err := ParseEd25519PrivateKeyB64(val)
		if err != nil {
			return nil, nil, false, fmt.Errorf("%s: %w", envVar, err)
		}
		return pub, priv, true, nil
	}
	pub, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		return nil, nil, false, fmt.Errorf("generate %s: %w", envVar, err)
	}
	return pub, priv, false, nil
}
