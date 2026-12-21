import React, { useEffect } from 'react';
import { LazyMotion, MotionConfig, domMax } from 'motion/react';
import { springs, pointer } from './config';

const FINE_POINTER = '(hover: hover) and (pointer: fine)';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function createPointerController() {
  const states = new Map();
  let frame = 0;
  let magneticEl = null;
  let spotlightEl = null;

  const enabled = () =>
    typeof window !== 'undefined' &&
    window.matchMedia(FINE_POINTER).matches &&
    !window.matchMedia(REDUCED_MOTION).matches;

  function ensure(el, kind) {
    let state = states.get(el);
    if (!state) {
      state = { kind, x: 0, y: 0, tx: 0, ty: 0, active: false };
      states.set(el, state);
    }
    return state;
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(tick);
  }

  function tick() {
    frame = 0;
    for (const [el, s] of states) {
      // Critically-damped-feeling exponential spring. It is frame-rate independent
      // and always continues from the current visual position when retargeted.
      const ease = 1 - Math.exp(-(s.kind === 'magnetic' ? 18 : 24) / 60);
      s.x += (s.tx - s.x) * ease;
      s.y += (s.ty - s.y) * ease;
      if (Math.abs(s.tx - s.x) < 0.03) s.x = s.tx;
      if (Math.abs(s.ty - s.y) < 0.03) s.y = s.ty;

      if (s.kind === 'magnetic') {
        el.style.setProperty('--mag-x', `${s.x.toFixed(2)}px`);
        el.style.setProperty('--mag-y', `${s.y.toFixed(2)}px`);
      } else {
        el.style.setProperty('--spot-x', `${s.x.toFixed(1)}px`);
        el.style.setProperty('--spot-y', `${s.y.toFixed(1)}px`);
        el.style.setProperty('--spot-opacity', String(Math.min(1, Math.hypot(s.x, s.y) / 60 + (s.active ? 0.2 : 0))));
      }

      if (!s.active && s.x === s.tx && s.y === s.ty) {
        if (s.kind === 'spotlight') {
          el.style.setProperty('--spot-opacity', '0');
        } else {
          el.style.removeProperty('--mag-x');
          el.style.removeProperty('--mag-y');
        }
        states.delete(el);
      }
    }
    let moving = false;
    for (const s of states.values()) {
      if (s.x !== s.tx || s.y !== s.ty) {
        moving = true;
        break;
      }
    }
    if (moving) schedule();
  }

  function release(el, state) {
    if (!state) return;
    state.active = false;
    state.tx = 0;
    state.ty = 0;
    schedule();
  }

  function onMove(e) {
    if (e.pointerType === 'touch' || !enabled()) return;

    const magTarget = e.target instanceof Element ? e.target.closest('[data-magnetic]') : null;
    if (magTarget !== magneticEl) {
      release(magneticEl, magneticEl ? states.get(magneticEl) : null);
      magneticEl = magTarget && !magTarget.matches(':disabled, [aria-disabled="true"]') ? magTarget : null;
    }
    if (magneticEl) {
      const rect = magneticEl.getBoundingClientRect();
      const dx = (e.clientX - (rect.left + rect.width / 2)) * pointer.magneticStrength;
      const dy = (e.clientY - (rect.top + rect.height / 2)) * pointer.magneticStrength;
      const len = Math.hypot(dx, dy);
      const scale = len > pointer.magneticLimit ? pointer.magneticLimit / len : 1;
      const s = ensure(magneticEl, 'magnetic');
      s.active = true;
      s.tx = dx * scale;
      s.ty = dy * scale;
      schedule();
    }

    const spotTarget = e.target instanceof Element ? e.target.closest('[data-spotlight]') : null;
    if (spotTarget !== spotlightEl) {
      release(spotlightEl, spotlightEl ? states.get(spotlightEl) : null);
      spotlightEl = spotTarget;
    }
    if (spotlightEl) {
      const rect = spotlightEl.getBoundingClientRect();
      const s = ensure(spotlightEl, 'spotlight');
      s.active = true;
      s.tx = e.clientX - rect.left;
      s.ty = e.clientY - rect.top;
      if (!s.primed) {
        s.x = s.tx;
        s.y = s.ty;
        s.primed = true;
      }
      schedule();
    }
  }

  function onLeaveWindow() {
    release(magneticEl, magneticEl ? states.get(magneticEl) : null);
    release(spotlightEl, spotlightEl ? states.get(spotlightEl) : null);
    magneticEl = null;
    spotlightEl = null;
  }

  return {
    connect() {
      document.addEventListener('pointermove', onMove, { passive: true });
      document.documentElement.addEventListener('pointerleave', onLeaveWindow, { passive: true });
      return () => {
        document.removeEventListener('pointermove', onMove);
        document.documentElement.removeEventListener('pointerleave', onLeaveWindow);
        if (frame) cancelAnimationFrame(frame);
        for (const [el, s] of states) {
          if (s.kind === 'magnetic') {
            el.style.removeProperty('--mag-x');
            el.style.removeProperty('--mag-y');
          } else {
            el.style.setProperty('--spot-opacity', '0');
          }
        }
        states.clear();
        magneticEl = null;
        spotlightEl = null;
        frame = 0;
      };
    },
  };
}

export default function MotionProvider({ children }) {
  useEffect(() => createPointerController().connect(), []);

  return (
    <LazyMotion features={domMax}>
      <MotionConfig reducedMotion="user" transition={springs.soft}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}
