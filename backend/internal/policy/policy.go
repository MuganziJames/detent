package policy

type Mode string

const (
	ModeShadow  Mode = "shadow"
	ModeEnforce Mode = "enforce"
)

// Verdict represents a pre-action Decision Receipt verdict.
type Verdict string

const (
	VerdictAllow    Verdict = "ALLOW"
	VerdictDeny     Verdict = "DENY"
	VerdictRefuse   Verdict = "REFUSE"
	VerdictEscalate Verdict = "ESCALATE"
	VerdictDefer    Verdict = "DEFER"
	VerdictObserve  Verdict = "OBSERVE"
)

type SegregationOfDuties struct {
	DisallowRequester bool `yaml:"disallow_requester" json:"disallow_requester"`
}

type Rule struct {
	ID                  string               `yaml:"id" json:"id"`
	Expr                string               `yaml:"expr" json:"expr"`
	OnFail              Verdict              `yaml:"on_fail,omitempty" json:"on_fail,omitempty"`
	OnMatch             Verdict              `yaml:"on_match,omitempty" json:"on_match,omitempty"`
	ApproversRef        string               `yaml:"approvers_ref,omitempty" json:"approvers_ref,omitempty"`
	SegregationOfDuties *SegregationOfDuties `yaml:"segregation_of_duties,omitempty" json:"segregation_of_duties,omitempty"`
}

type Policy struct {
	PolicyID              string         `yaml:"policy_id" json:"policy_id"`
	TargetTool            string         `yaml:"target_tool" json:"target_tool"`
	Mode                  Mode           `yaml:"mode" json:"mode"`
	FailClosedOnStale     bool           `yaml:"fail_closed_on_stale_state" json:"fail_closed_on_stale_state"`
	Params                map[string]any `yaml:"params" json:"params"`
	Rules                 []Rule         `yaml:"rules" json:"rules"`
}
