import { useCallback, useEffect, useState } from 'react';

interface Result<T> {
  load: (signal: AbortSignal) => Promise<T>;
  data?: T;
  error?: Error;
}

// Pass a memoized `load`: a new function means a new resource.
export function useResource<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<Result<T>>();

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ load, data });
      },
      (error: Error) => {
        // Data that is already on screen stays there when a reload fails.
        if (controller.signal.aborted) return;
        setResult((previous) => ({
          load,
          data: previous?.load === load ? previous.data : undefined,
          error,
        }));
      },
    );
    return () => controller.abort();
  }, [load, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const setData = useCallback((data: T) => setResult({ load, data }), [load]);
  const current = result?.load === load ? result : undefined;

  return {
    data: current?.data,
    error: current?.error,
    reload,
    setData,
  };
}
