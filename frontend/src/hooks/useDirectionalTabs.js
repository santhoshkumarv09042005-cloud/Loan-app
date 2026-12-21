import { useCallback, useRef, useState } from 'react';

/**
 * Directional tab state. Direction follows the supplied visual order:
 * moving right/down enters from the right, moving left/up enters from the left.
 */
export default function useDirectionalTabs(initialTab, order = []) {
  const [state, setState] = useState({ tab: initialTab, direction: 1 });
  const orderRef = useRef(order);
  orderRef.current = order;

  const selectTab = useCallback((next) => {
    setState((prev) => {
      if (prev.tab === next) return prev;
      const ids = orderRef.current;
      const from = ids.indexOf(prev.tab);
      const to = ids.indexOf(next);
      return { tab: next, direction: from !== -1 && to !== -1 && to < from ? -1 : 1 };
    });
  }, []);

  return [state.tab, selectTab, state.direction];
}
