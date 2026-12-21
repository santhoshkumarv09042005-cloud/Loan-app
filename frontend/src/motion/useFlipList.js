import { useCallback, useLayoutEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';

/**
 * Stable-key FLIP for table rows and card lists.
 * Call capture() immediately before changing sort/pagination state. The layout
 * effect then animates only keys that existed before and after the update.
 * Rows that are new/removed are left to normal enter/exit layout.
 */
export default function useFlipList(items, getKey) {
  const nodes = useRef(new Map());
  const animations = useRef(new Map());
  const firstRects = useRef(null);
  const reduceMotion = useReducedMotion();
  const keys = items.map((item) => String(getKey(item)));
  const keysRef = useRef(keys);
  keysRef.current = keys;

  const register = useCallback((key, node) => {
    const id = String(key);
    if (node) nodes.current.set(id, node);
    else nodes.current.delete(id);
  }, []);

  const capture = useCallback(() => {
    if (reduceMotion || typeof window === 'undefined') {
      firstRects.current = null;
      return;
    }
    const rects = new Map();
    for (const [id, node] of nodes.current) {
      if (node?.isConnected) rects.set(id, node.getBoundingClientRect());
    }
    firstRects.current = rects;
  }, [reduceMotion]);

  useLayoutEffect(() => {
    const first = firstRects.current;
    if (!first) return undefined;
    firstRects.current = null;

    // Stop any previous FLIP before measuring the new layout. The captured
    // rects above are visual rects, so this preserves continuity when sorting
    // is retriggered mid-animation.
    for (const animation of animations.current.values()) {
      try { animation.cancel(); } catch { /* already finished */ }
    }
    animations.current.clear();
    for (const node of nodes.current.values()) {
      if (node) node.style.transform = '';
    }

    if (reduceMotion) return undefined;

    const currentKeys = keysRef.current;
    currentKeys.forEach((id, index) => {
      const node = nodes.current.get(id);
      const before = first.get(id);
      if (!node || !before) return;
      const after = node.getBoundingClientRect();
      const deltaY = before.top - after.top;
      const deltaX = before.left - after.left;
      if (Math.abs(deltaY) < 0.5 && Math.abs(deltaX) < 0.5) return;
      if (typeof node.animate !== 'function') return;

      const animation = node.animate(
        [
          { transform: `translate3d(${deltaX}px, ${deltaY}px, 0)` },
          { transform: 'translate3d(0, 0, 0)' },
        ],
        {
          duration: 360,
          delay: Math.min(index * 8, 48),
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'both',
        }
      );
      animations.current.set(id, animation);
      animation.addEventListener('finish', () => {
        if (animations.current.get(id) === animation) {
          animations.current.delete(id);
          node.style.transform = '';
        }
      }, { once: true });
    });
    return undefined;
  }, [items, reduceMotion]);

  // Cancel animations when the consuming view unmounts.
  useLayoutEffect(() => () => {
    for (const animation of animations.current.values()) {
      try { animation.cancel(); } catch { /* noop */ }
    }
    animations.current.clear();
  }, []);

  return { capture, register };
}
