import { useCallback, useEffect, useState } from 'react';

import { ApiError, api } from '@/api/client';
import type { Health } from '@/api/types';

export type BackendStatus =
  | { state: 'checking' }
  | { state: 'online'; health: Health }
  | { state: 'offline'; error: ApiError };

export function useBackendStatus() {
  const [status, setStatus] = useState<BackendStatus>({ state: 'checking' });

  const refresh = useCallback(async () => {
    setStatus({ state: 'checking' });
    try {
      setStatus({ state: 'online', health: await api.health() });
    } catch (e) {
      setStatus({
        state: 'offline',
        error: e instanceof ApiError ? e : new ApiError('Unknown error', 'unknown', null),
      });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { status, refresh };
}
