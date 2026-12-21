import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';

// Animates the rendered text without React renders on each frame. The final
// value is always exposed to assistive technology through aria-label.
export default function AnimatedNumber({
  value,
  format = (v) => String(Math.round(v)),
  prefix = '',
  suffix = '',
  animateOnMount = false,
  duration = 460,
  className = '',
  style,
}) {
  const target = Number.isFinite(Number(value)) ? Number(value) : 0;
  const reduce = useReducedMotion();
  const nodeRef = useRef(null);
  const currentRef = useRef(animateOnMount && !reduce ? 0 : target);
  const targetRef = useRef(target);
  const frameRef = useRef(0);
  const finalLabel = `${prefix}${format(target)}${suffix}`;

  useEffect(() => {
    targetRef.current = target;
    const node = nodeRef.current;
    if (!node) return undefined;
    if (reduce) {
      cancelAnimationFrame(frameRef.current);
      currentRef.current = target;
      node.textContent = `${prefix}${format(target)}${suffix}`;
      return undefined;
    }

    const from = currentRef.current;
    if (from === target) {
      node.textContent = `${prefix}${format(target)}${suffix}`;
      return undefined;
    }

    cancelAnimationFrame(frameRef.current);
    const delta = Math.abs(target - from);
    const span = Math.min(650, Math.max(180, duration * Math.min(1.5, Math.log10(delta + 10) / 2)));
    const start = performance.now();

    const step = (now) => {
      const progress = Math.min(1, (now - start) / span);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = from + (target - from) * eased;
      currentRef.current = progress === 1 ? target : next;
      node.textContent = `${prefix}${format(currentRef.current)}${suffix}`;
      if (progress < 1) frameRef.current = requestAnimationFrame(step);
    };
    frameRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameRef.current);
    // format is intentionally represented by the value/prefix/suffix contract.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, reduce, prefix, suffix]);

  return (
    <span
      className={`tabular animated-number ${className}`.trim()}
      style={style}
      aria-label={finalLabel}
      ref={nodeRef}
    >
      {prefix}{format(animateOnMount && !reduce ? 0 : target)}{suffix}
    </span>
  );
}
