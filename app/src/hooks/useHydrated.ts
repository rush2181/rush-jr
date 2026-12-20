import { useEffect, useState } from 'react';

/**
 * False during the web build's pre-render and the first client render, true after.
 * Use it for values that only exist on the device (clock, localStorage) so the
 * pre-rendered HTML and the first client render match.
 */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}
