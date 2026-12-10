package snapshots

import (
	"errors"
	"fmt"
	"time"
)

type ConsistencyLevel string

const (
	ConsistencyObserved   ConsistencyLevel = "OBSERVED"
	ConsistencySerialized ConsistencyLevel = "SERIALIZED"
	ConsistencyFenced     ConsistencyLevel = "FENCED"
)

var (
	ErrStaleState       = errors.New("state source exceeded max_age_ms")
	ErrSourceSkew       = errors.New("cross-source state skew exceeded max_source_skew_ms")
	ErrMissingSources   = errors.New("state snapshot contains no sources")
	ErrConsistencyBelow = errors.New("source consistency level below policy requirement")
)

type SourceVersion struct {
	SourceID         string           `json:"source_id"`
	Version          string           `json:"version"`
	ObservedAt       time.Time        `json:"observed_at"`
	SourceUpdatedAt  *time.Time       `json:"source_updated_at,omitempty"`
	MaxAge           time.Duration    `json:"max_age_ns"`
	ConsistencyLevel ConsistencyLevel `json:"consistency_level"`
	Data             map[string]any   `json:"data,omitempty"`
}

type StateSnapshot struct {
	SnapshotID  string          `json:"snapshot_id"`
	TenantID    string          `json:"tenant_id"`
	CapturedAt  time.Time       `json:"captured_at"`
	Versions    []SourceVersion `json:"versions"`
	MaxSkew     time.Duration   `json:"max_skew_ns"`
	StateDigest string          `json:"state_digest"`
}

// Validate checks per-source freshness (max_age_ms) and cross-source skew (max_source_skew_ms).
func (s *StateSnapshot) Validate(now time.Time) error {
	if len(s.Versions) == 0 {
		return ErrMissingSources
	}

	var minObs, maxObs time.Time
	for i, v := range s.Versions {
		if v.MaxAge > 0 && now.Sub(v.ObservedAt) > v.MaxAge {
			return fmt.Errorf("%w: source=%s age=%s max_age=%s", ErrStaleState, v.SourceID, now.Sub(v.ObservedAt), v.MaxAge)
		}
		if i == 0 || v.ObservedAt.Before(minObs) {
			minObs = v.ObservedAt
		}
		if i == 0 || v.ObservedAt.After(maxObs) {
			maxObs = v.ObservedAt
		}
	}

	if s.MaxSkew > 0 && maxObs.Sub(minObs) > s.MaxSkew {
		return fmt.Errorf("%w: skew=%s max_skew=%s", ErrSourceSkew, maxObs.Sub(minObs), s.MaxSkew)
	}

	return nil
}

// MeetsConsistency returns true if achieved satisfies required.
func MeetsConsistency(achieved, required ConsistencyLevel) bool {
	rank := map[ConsistencyLevel]int{
		ConsistencyObserved:   1,
		ConsistencySerialized: 2,
		ConsistencyFenced:     3,
	}
	return rank[achieved] >= rank[required] && rank[required] > 0
}
