package providers

import (
	"context"
	"fmt"

	"github.com/detent-dev/detent/internal/connectors"
	"golang.org/x/sync/singleflight"
)

// CoalescingFetcher deduplicates concurrent upstream state fetches for the same resource.
type CoalescingFetcher struct {
	group singleflight.Group
}

func NewCoalescingFetcher() *CoalescingFetcher {
	return &CoalescingFetcher{}
}

func (f *CoalescingFetcher) Fetch(
	ctx context.Context,
	adapter connectors.Adapter,
	req connectors.FetchStateRequest,
) (connectors.FetchStateResponse, error) {
	key := fmt.Sprintf("%s:%s:%s", req.TenantID, req.SourceID, req.ResourceID)
	v, err, _ := f.group.Do(key, func() (any, error) {
		return adapter.FetchState(ctx, req)
	})
	if err != nil {
		return connectors.FetchStateResponse{}, err
	}
	return v.(connectors.FetchStateResponse), nil
}
