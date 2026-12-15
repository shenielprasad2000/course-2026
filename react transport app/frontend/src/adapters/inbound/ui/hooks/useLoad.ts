import { useFocusEffect } from '@react-navigation/native';
import { type DependencyList, useCallback, useEffect, useRef, useState } from 'react';
import { messageOf } from '../../../../domain';

export interface LoadState<T> {
  readonly data: T | undefined;
  readonly error: string | null;
  readonly loading: boolean;
  reload(): Promise<void>;
}

/**
 * Runs an async use-case call and tracks loading / error / data. Stale responses are ignored.
 * With `refreshOnFocus` the call also repeats whenever the screen comes back into view.
 */
export function useLoad<T>(fn: () => Promise<T>, deps: DependencyList, options: { refreshOnFocus?: boolean; skip?: boolean } = {}): LoadState<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!options.skip);
  const run = useRef(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const reload = useCallback(async () => {
    const id = ++run.current;
    setLoading(true);
    try {
      const result = await fnRef.current();
      if (id === run.current) {
        setData(result);
        setError(null);
      }
    } catch (e) {
      if (id === run.current) setError(messageOf(e));
    } finally {
      if (id === run.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    if (!options.refreshOnFocus && !options.skip) void reload();
  }, [reload, options.refreshOnFocus, options.skip]);

  useFocusEffect(
    useCallback(() => {
      if (options.refreshOnFocus && !options.skip) void reload();
    }, [reload, options.refreshOnFocus, options.skip]),
  );

  return { data, error, loading, reload };
}
