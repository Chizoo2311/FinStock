import { useCallback, useRef, useState } from 'react';

// Prevents repeated clicks from starting the same mutation more than once.
export const useAsyncAction = () => {
  const inFlight = useRef(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState(null);

  const run = useCallback(async (action) => {
    if (inFlight.current) return undefined;
    inFlight.current = true;
    setProcessing(true);
    setError(null);
    try {
      return await action();
    } catch (actionError) {
      setError(actionError);
      throw actionError;
    } finally {
      inFlight.current = false;
      setProcessing(false);
    }
  }, []);

  const resetError = useCallback(() => setError(null), []);

  return { processing, error, run, resetError };
};
