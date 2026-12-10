package connectors

import (
	"fmt"
	"os"

	"github.com/detent-dev/detent/internal/state/snapshots"
	"gopkg.in/yaml.v3"
)

type PreCommitReservation struct {
	Source                       string `yaml:"source" json:"source"`
	Action                       string `yaml:"action" json:"action"`
	ReleaseOnDeterministicReject string `yaml:"release_on_deterministic_reject,omitempty" json:"release_on_deterministic_reject,omitempty"`
}

type StateConsistencyPolicy struct {
	MaxSourceSkewMs   int  `yaml:"max_source_skew_ms" json:"max_source_skew_ms"`
	RequireAllSources bool `yaml:"require_all_sources" json:"require_all_sources"`
	FailClosed        bool `yaml:"fail_closed" json:"fail_closed"`
}

type StateSourceRequirement struct {
	Source              string                     `yaml:"source" json:"source"`
	MaxAgeMs            int                        `yaml:"max_age_ms" json:"max_age_ms"`
	RequiredConsistency snapshots.ConsistencyLevel `yaml:"required_consistency" json:"required_consistency"`
}

type StateRequirements struct {
	Consistency StateConsistencyPolicy   `yaml:"consistency" json:"consistency"`
	Sources     []StateSourceRequirement `yaml:"sources" json:"sources"`
}

// ToolManifest declares a pinned tool contract, capabilities, pre-commit reservation, and state requirements.
type ToolManifest struct {
	Tool                  string                `yaml:"tool" json:"tool"`
	ManifestVersion       string                `yaml:"manifest_version" json:"manifest_version"`
	Adapter               string                `yaml:"adapter" json:"adapter"`
	ResourceKeyExpr       string                `yaml:"resource_key_expr" json:"resource_key_expr"`
	Reversibility         string                `yaml:"reversibility" json:"reversibility"`
	ExecutionCapabilities ExecutionCapabilities `yaml:"execution_capabilities" json:"execution_capabilities"`
	PreCommitReservation  *PreCommitReservation `yaml:"pre_commit_reservation,omitempty" json:"pre_commit_reservation,omitempty"`
	StateRequirements     StateRequirements     `yaml:"state_requirements" json:"state_requirements"`
}

func LoadManifestFile(path string) (*ToolManifest, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read manifest %s: %w", path, err)
	}
	var m ToolManifest
	if err := yaml.Unmarshal(raw, &m); err != nil {
		return nil, fmt.Errorf("parse manifest %s: %w", path, err)
	}
	if m.Tool == "" || m.ManifestVersion == "" {
		return nil, fmt.Errorf("manifest %s missing required tool or manifest_version", path)
	}
	return &m, nil
}
