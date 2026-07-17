import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

interface FetchResult<T> {
  url: string;
  data: T | null;
  error: string | null;
}

/** Busca GET com estados de loading/erro e recarga manual. `url === null` desativa a busca. */
export function useApi<T>(url: string | null) {
  const [tick, setTick] = useState(0);
  const [result, setResult] = useState<FetchResult<T> | null>(null);

  useEffect(() => {
    if (url === null) return;
    let cancelled = false;
    api
      .get<T>(url)
      .then((d) => {
        if (!cancelled) setResult({ url, data: d, error: null });
      })
      .catch((err: Error) => {
        if (!cancelled) setResult({ url, data: null, error: err.message });
      });
    return () => {
      cancelled = true;
    };
  }, [url, tick]);

  const current = url !== null && result?.url === url ? result : null;
  const reload = useCallback(() => setTick((t) => t + 1), []);

  return {
    data: current?.data ?? null,
    error: current?.error ?? null,
    loading: url !== null && current === null,
    reload,
  };
}
