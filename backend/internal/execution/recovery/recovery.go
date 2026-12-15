package recovery

import (
	"context"

	"github.com/detent-dev/detent/internal/connectors"
)

type Outcome struct {
	Resolved     bool
	Escalated    bool
	UpstreamRef  string
	Status       string
	EffectDigest string
}

// ReconcileUnknown queries the upstream adapter only if reconciliation is supported;
// otherwise it escalates without blind retrying.
func ReconcileUnknown(
	ctx context.Context,
	adapter connectors.Adapter,
	tenantID, idempotencyKey string,
) (Outcome, error) {
	caps := adapter.Capabilities()
	if !caps.Reconciliation.Supported {
		return Outcome{Resolved: false, Escalated: true, Status: "ESCALATED"}, nil
	}

	res, err := adapter.Reconcile(ctx, tenantID, idempotencyKey)
	if err != nil {
		return Outcome{}, err
	}
	if !res.Found {
		return Outcome{Resolved: false, Escalated: true, Status: "ESCALATED"}, nil
	}
	return Outcome{
		Resolved:     true,
		Escalated:    false,
		UpstreamRef:  res.UpstreamRef,
		Status:       res.Status,
		EffectDigest: res.EffectDigest,
	}, nil
}
