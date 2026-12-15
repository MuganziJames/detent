package coordinator

import "fmt"

// State represents the strictly monotonic coordinator execution lifecycle state.
type State string

const (
	StateReceived         State = "RECEIVED"
	StateEvaluating       State = "EVALUATING"
	StateAwaitingApproval State = "AWAITING_APPROVAL"
	StateReEvaluating     State = "RE_EVALUATING"
	StateReserving        State = "RESERVING"
	StateSigningDecision  State = "SIGNING_DECISION"
	StateExecuting        State = "EXECUTING"
	StateCommitted        State = "COMMITTED"
	StateDenied           State = "DENIED"
	StateRefused          State = "REFUSED"
	StateUnknownOutcome   State = "UNKNOWN_OUTCOME"
	StateCompensating     State = "COMPENSATING"
	StateCompensated      State = "COMPENSATED"
	StateEscalated        State = "ESCALATED"
)

var allowedTransitions = map[State]map[State]bool{
	StateReceived: {
		StateEvaluating: true,
		StateRefused:    true,
	},
	StateEvaluating: {
		StateAwaitingApproval: true,
		StateReserving:        true,
		StateSigningDecision:  true,
		StateDenied:           true,
		StateRefused:          true,
	},
	StateAwaitingApproval: {
		// Post-approval never jumps straight to execution; it always re-evaluates fresh state.
		StateReEvaluating: true,
		StateDenied:       true,
		StateRefused:      true,
	},
	StateReEvaluating: {
		StateReserving:       true,
		StateSigningDecision: true,
		StateDenied:          true,
		StateRefused:         true,
	},
	StateReserving: {
		StateSigningDecision: true,
		StateRefused:         true,
		StateDenied:          true,
	},
	StateSigningDecision: {
		StateExecuting: true,
		StateRefused:   true,
	},
	StateExecuting: {
		StateCommitted:      true,
		StateDenied:         true,
		StateRefused:        true,
		StateUnknownOutcome: true,
		StateCompensating:   true,
	},
	StateCommitted: {
		// Explicit compensating rollback for compensatable tools only.
		StateCompensating: true,
	},
	StateUnknownOutcome: {
		StateCommitted:    true,
		StateCompensating: true,
		StateEscalated:    true,
	},
	StateCompensating: {
		StateCompensated: true,
		StateEscalated:   true,
	},
}

// IsTerminal reports whether a state is terminal and cannot be reopened.
func (s State) IsTerminal() bool {
	switch s {
	case StateCommitted, StateDenied, StateRefused, StateCompensated, StateEscalated:
		return true
	default:
		return false
	}
}

// CanTransition verifies whether moving from current to next preserves monotonicity.
func CanTransition(current, next State) error {
	if targets, ok := allowedTransitions[current]; ok && targets[next] {
		return nil
	}
	if current.IsTerminal() {
		return fmt.Errorf("cannot transition out of terminal state %s to %s", current, next)
	}
	return fmt.Errorf("invalid execution state transition: %s -> %s", current, next)
}
