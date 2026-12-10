package proofs

import (
	"crypto/ed25519"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"time"
)

var (
	ErrInvalidSignature = errors.New("ed25519 receipt signature verification failed")
	ErrSameKeyViolation = errors.New("decision maker and executor must use separated keys")
)

type Digest struct {
	SHA256 string `json:"sha256"`
}

type SignedReceipt struct {
	ReceiptID     string `json:"receiptId"`
	ReceiptType   string `json:"receiptType"`
	SignerID      string `json:"signerId"`
	CanonicalJSON []byte `json:"canonicalJson"`
	ContentSHA256 string `json:"contentSha256"`
	SignatureB64  string `json:"signatureB64"`
	IssuedAt      time.Time `json:"issuedAt"`
}

// KeyedHMAC computes a deterministic HMAC-SHA256 token for PII identifiers
// so CEL policies can evaluate equality without storing raw PII.
func KeyedHMAC(secret []byte, value string) string {
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(value))
	return hex.EncodeToString(mac.Sum(nil))
}

// SHA256Hex returns the lowercase hex SHA-256 digest of b.
func SHA256Hex(b []byte) string {
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

// SignCanonicalBytes signs canonical JSON bytes with Ed25519.
func SignCanonicalBytes(
	receiptID, receiptType, signerID string,
	canonicalJSON []byte,
	priv ed25519.PrivateKey,
) SignedReceipt {
	sig := ed25519.Sign(priv, canonicalJSON)
	return SignedReceipt{
		ReceiptID:     receiptID,
		ReceiptType:   receiptType,
		SignerID:      signerID,
		CanonicalJSON: canonicalJSON,
		ContentSHA256: SHA256Hex(canonicalJSON),
		SignatureB64:  base64.StdEncoding.EncodeToString(sig),
		IssuedAt:      time.Now().UTC(),
	}
}

// VerifyLayer1 checks SHA-256 integrity and the Ed25519 signature over canonical bytes.
func VerifyLayer1(r SignedReceipt, pub ed25519.PublicKey) error {
	if SHA256Hex(r.CanonicalJSON) != r.ContentSHA256 {
		return ErrInvalidSignature
	}
	sig, err := base64.StdEncoding.DecodeString(r.SignatureB64)
	if err != nil {
		return ErrInvalidSignature
	}
	if !ed25519.Verify(pub, r.CanonicalJSON, sig) {
		return ErrInvalidSignature
	}
	return nil
}
