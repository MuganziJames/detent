package snapshots

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"time"
)

// Requirement specifies the freshness and consistency tier required for a single source.
type Requirement struct {
	SourceID            string
	MaxAge              time.Duration
	RequiredConsistency ConsistencyLevel
}

// Build validates all required sources, enforces per-source consistency tiers (never downgrading),
// checks freshness and cross-source skew, and computes a deterministic StateDigest.
func Build(
	snapshotID string,
	tenantID string,
	capturedAt time.Time,
	maxSkew time.Duration,
	reqs []Requirement,
	versions []SourceVersion,
) (*StateSnapshot, error) {
	bySource := make(map[string]SourceVersion, len(versions))
	for _, v := range versions {
		bySource[v.SourceID] = v
	}

	ordered := make([]SourceVersion, 0, len(reqs))
	for _, req := range reqs {
		v, ok := bySource[req.SourceID]
		if !ok {
			return nil, fmt.Errorf("%w: missing required source %s", ErrMissingSources, req.SourceID)
		}
		if !MeetsConsistency(v.ConsistencyLevel, req.RequiredConsistency) {
			return nil, fmt.Errorf(
				"%w: source=%s achieved=%s required=%s",
				ErrConsistencyBelow,
				req.SourceID,
				v.ConsistencyLevel,
				req.RequiredConsistency,
			)
		}
		v.MaxAge = req.MaxAge
		ordered = append(ordered, v)
	}

	snap := &StateSnapshot{
		SnapshotID: snapshotID,
		TenantID:   tenantID,
		CapturedAt: capturedAt,
		Versions:   ordered,
		MaxSkew:    maxSkew,
	}

	if err := snap.Validate(capturedAt); err != nil {
		return nil, err
	}

	raw, err := canonicalJSON(snap.Versions)
	if err != nil {
		return nil, fmt.Errorf("marshal snapshot versions: %w", err)
	}
	sum := sha256.Sum256(raw)
	snap.StateDigest = hex.EncodeToString(sum[:])

	return snap, nil
}

// canonicalJSON normalizes structs/maps through an intermediate generic representation
// so object keys are serialized in deterministic lexicographical order (RFC 8785 compatible for ASCII keys).
func canonicalJSON(v any) ([]byte, error) {
	b, err := json.Marshal(v)
	if err != nil {
		return nil, err
	}
	var normalized any
	if err := json.Unmarshal(b, &normalized); err != nil {
		return nil, err
	}
	return json.Marshal(normalized)
}
