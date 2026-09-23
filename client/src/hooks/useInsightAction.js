import { useEffect, useRef, useState } from 'react';
import { useAsyncAction } from './useAsyncAction';

export const useInsightAction = () => {
  const { processing, run } = useAsyncAction();
  const deadline = useRef(0);
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (!cooldown) return undefined;
    const timer = setInterval(() => setCooldown(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000))), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);
  const runInsight = (action) => {
    if (Date.now() < deadline.current) return undefined;
    return run(async () => {
      try { return await action(); }
      finally {
        deadline.current = Date.now() + 30000;
        setCooldown(30);
      }
    });
  };
  return { processing, cooldown, run: runInsight };
};
