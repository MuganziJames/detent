import { useCallback, useEffect, useState } from 'react';
import { listExecutions, type ExecutionOutcome } from './api';

export function useExecutions(state?: string) {
  const [items, setItems] = useState<ExecutionOutcome[]>([]);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      setItems(await listExecutions({ state }));
      setOffline(false);
    } catch {
      setOffline(true);
    } finally {
      setLoading(false);
    }
  }, [state]);

  useEffect(() => {
    reload();
    const t = setInterval(reload, 8000);
    return () => clearInterval(t);
  }, [reload]);

  return { items, offline, loading, reload };
}
