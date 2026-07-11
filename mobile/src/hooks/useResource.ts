import { DependencyList, useCallback, useEffect, useState } from 'react';

export function useResource<T>(loader: () => Promise<T>, dependencies: DependencyList = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'initial') => {
    mode === 'initial' ? setLoading(true) : setRefreshing(true);
    setError(null);
    try {
      const result = await loader();
      setData(result);
      return result;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Unable to load this data.';
      setError(message);
      return null;
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  // The caller owns the loader dependency list, which mirrors useEffect's API.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencies);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, setData, loading, refreshing, error, refresh: () => load('refresh'), reload: () => load('initial') };
}
